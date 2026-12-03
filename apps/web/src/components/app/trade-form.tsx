"use client";

import {
	computeR,
	computeRTarget,
	type EmotionAfter,
	type EmotionBefore,
	scoreTrade,
} from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
	money,
	parseDecimal,
	pnlTone,
	rMultiple,
	toLocalInput,
} from "@/lib/format";
import {
	type Account,
	ASSET_CLASSES,
	browserTimezone,
	type SetupOption,
	SIDES,
	storage,
	type TradeDetail,
	type TradeInput,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";
import {
	CapturesField,
	type PendingCapture,
	sendPendingCaptures,
} from "./captures";
import {
	AfterPicker,
	EmotionPicker,
	IntensityPicker,
	ScorePanel,
	YesNo,
} from "./checkin";
import { MistakesPicker } from "./mistakes";
import { RulesToday } from "./rules-today";
import { SetupPicker } from "./setup-picker";
import {
	buttonDanger,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	Field,
	input,
	PageHeader,
	Segmented,
	select,
} from "./ui";

const LAST_ACCOUNT_KEY = "jt.lastAccount";

type Form = {
	accountId: string;
	symbol: string;
	side: TradeInput["side"];
	status: TradeInput["status"];
	assetClass: NonNullable<TradeInput["assetClass"]> | "";
	openedAt: string;
	closedAt: string;
	outcome: "gain" | "loss";
	amount: string;
	fees: string;
	quantity: string;
	entryPrice: string;
	exitPrice: string;
	stopLoss: string;
	takeProfit: string;
	notes: string;
	// Check-in émotionnel (null = pas répondu)
	emotionBefore: EmotionBefore | null;
	emotionAfter: EmotionAfter | null;
	emotionIntensity: number | null;
	followedPlan: boolean | null;
	stopPlaced: boolean | null;
	sizeRespected: boolean | null;
	exitAsPlanned: boolean | null;
	mistakes: string[];
	/** "" : pas de stratégie. */
	setupId: string;
	rulesFollowed: string[];
};

const EMPTY_CHECKIN = {
	emotionBefore: null,
	emotionAfter: null,
	emotionIntensity: null,
	followedPlan: null,
	stopPlaced: null,
	sizeRespected: null,
	exitAsPlanned: null,
} as const;

type NumberField =
	| "amount"
	| "fees"
	| "quantity"
	| "entryPrice"
	| "exitPrice"
	| "stopLoss"
	| "takeProfit";

const DETAIL_FIELDS: NumberField[] = [
	"quantity",
	"entryPrice",
	"exitPrice",
	"stopLoss",
	"takeProfit",
];

const decimalText = (n: number | null) =>
	n === null ? "" : String(n).replace(".", ",");

function emptyForm(accountId: string): Form {
	return {
		accountId,
		symbol: "",
		side: "long",
		status: "closed",
		assetClass: "",
		openedAt: toLocalInput(new Date()),
		closedAt: "",
		outcome: "gain",
		amount: "",
		fees: "",
		quantity: "",
		entryPrice: "",
		exitPrice: "",
		stopLoss: "",
		takeProfit: "",
		notes: "",
		...EMPTY_CHECKIN,
		mistakes: [],
		setupId: "",
		rulesFollowed: [],
	};
}

function fromTrade(t: TradeDetail): Form {
	return {
		accountId: t.accountId,
		symbol: t.symbol,
		side: t.side,
		status: t.status,
		assetClass: t.assetClass ?? "",
		openedAt: toLocalInput(new Date(t.openedAt)),
		closedAt: t.closedAt ? toLocalInput(new Date(t.closedAt)) : "",
		outcome: (t.grossPnl ?? 0) < 0 ? "loss" : "gain",
		amount: t.grossPnl === null ? "" : decimalText(Math.abs(t.grossPnl)),
		fees: t.fees ? decimalText(t.fees) : "",
		quantity: decimalText(t.quantity),
		entryPrice: decimalText(t.entryPrice),
		exitPrice: decimalText(t.exitPrice),
		stopLoss: decimalText(t.stopLoss),
		takeProfit: decimalText(t.takeProfit),
		notes: t.notes ?? "",
		emotionBefore: t.emotionBefore,
		emotionAfter: t.emotionAfter,
		emotionIntensity: t.emotionIntensity,
		followedPlan: t.followedPlan,
		stopPlaced: t.stopPlaced,
		sizeRespected: t.sizeRespected,
		exitAsPlanned: t.exitAsPlanned,
		mistakes: t.mistakes,
		setupId: t.setupId ?? "",
		rulesFollowed: t.rulesFollowed,
	};
}

/** Prix saisi, ou null s'il est vide ou invalide. */
const priceOf = (s: string) => {
	const v = parseDecimal(s);
	return v === null || Number.isNaN(v) ? null : v;
};

/** Mêmes calculs que le serveur (packages/api/src/score.ts), affichés pendant la saisie. */
function liveScore(f: Form, setup: SetupOption | undefined) {
	const closed = f.status === "closed";
	const entry = priceOf(f.entryPrice);
	const stop = priceOf(f.stopLoss);
	const r = closed ? computeR(f.side, entry, priceOf(f.exitPrice), stop) : null;
	const score = scoreTrade({
		closed,
		emotionBefore: f.emotionBefore,
		intensity: f.emotionIntensity,
		followedPlan: f.followedPlan,
		stopPlaced: f.stopPlaced ?? (stop !== null ? true : null),
		sizeRespected: f.sizeRespected,
		exitAsPlanned: f.exitAsPlanned,
		rMultiple: r,
		rTarget: computeRTarget(f.side, entry, priceOf(f.takeProfit), stop),
		setupRules: setup?.rules.length
			? {
					total: setup.rules.length,
					followed: setup.rules.filter((r) => f.rulesFollowed.includes(r.id))
						.length,
				}
			: null,
	});
	return { r, score };
}

export function TradeForm({ tradeId }: { tradeId?: string }) {
	const trpc = useTRPC();
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const existing = useQuery({
		...trpc.trades.get.queryOptions({ id: tradeId ?? "" }),
		enabled: !!tradeId,
	});

	const title = tradeId ? "Modifier le trade" : "Nouveau trade";

	if (accounts.isPending || (tradeId && existing.isPending)) {
		return (
			<div>
				<PageHeader title={title} />
				<div className="bg-muted/60 h-96 animate-pulse rounded-2xl" />
			</div>
		);
	}

	if (tradeId && existing.isError) {
		return (
			<div>
				<PageHeader title={title} />
				<EmptyState
					title="Trade introuvable"
					description="Il a peut-être été supprimé."
					action={
						<Link href="/trades" className={buttonSecondary}>
							Retour aux trades
						</Link>
					}
				/>
			</div>
		);
	}

	const usable = (accounts.data ?? []).filter(
		(a) => !a.archived || a.id === existing.data?.accountId,
	);
	if (usable.length === 0) {
		return (
			<div>
				<PageHeader title={title} />
				<EmptyState
					icon={<Wallet className="size-6" />}
					title="Crée d'abord un compte de trading"
					description="Chaque trade est rattaché à un compte&nbsp;: ton compte perso, un challenge ou un compte financé."
					action={
						<Link href="/comptes?nouveau=1" className={buttonPrimary}>
							Créer un compte
						</Link>
					}
				/>
			</div>
		);
	}

	return (
		<TradeFormInner
			key={existing.data?.id ?? "new"}
			title={title}
			accounts={usable}
			trade={existing.data}
		/>
	);
}

function TradeFormInner({
	title,
	accounts,
	trade,
}: {
	title: string;
	accounts: Account[];
	trade?: TradeDetail;
}) {
	const trpc = useTRPC();
	const router = useRouter();
	const queryClient = useQueryClient();
	const symbols = useQuery(trpc.trades.symbols.queryOptions());
	const setups = useQuery(trpc.setups.options.queryOptions());
	const create = useMutation(trpc.trades.create.mutationOptions());
	const update = useMutation(trpc.trades.update.mutationOptions());
	const remove = useMutation(trpc.trades.remove.mutationOptions());
	const symbolRef = useRef<HTMLInputElement>(null);

	const defaultAccount = useMemo(() => {
		const last = storage.get(LAST_ACCOUNT_KEY);
		return accounts.find((a) => a.id === last)?.id ?? accounts[0]?.id ?? "";
	}, [accounts]);

	const [form, setForm] = useState<Form>(() =>
		trade ? fromTrade(trade) : emptyForm(defaultAccount),
	);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [pendingCaptures, setPendingCaptures] = useState<PendingCapture[]>([]);
	const [details, setDetails] = useState(
		!!trade &&
			[trade.entryPrice, trade.exitPrice, trade.stopLoss, trade.quantity].some(
				(v) => v !== null,
			),
	);

	useEffect(() => {
		if (!trade) symbolRef.current?.focus();
	}, [trade]);

	const set = <K extends keyof Form>(key: K, value: Form[K]) =>
		setForm((f) => ({ ...f, [key]: value }));

	const account = accounts.find((a) => a.id === form.accountId);
	const currency = account?.currency ?? "USD";
	const closed = form.status === "closed";

	const amount = parseDecimal(form.amount);
	const fees = parseDecimal(form.fees);
	const gross =
		amount === null || Number.isNaN(amount)
			? null
			: form.outcome === "loss"
				? -Math.abs(amount)
				: Math.abs(amount);
	const net =
		gross === null
			? null
			: gross - (fees === null || Number.isNaN(fees) ? 0 : fees);
	const setup = setups.data?.find((s) => s.id === form.setupId);
	const { r, score } = liveScore(form, setup);
	const stopFromPrice =
		form.stopPlaced === null && priceOf(form.stopLoss) !== null;

	function onSymbol(value: string) {
		const upper = value.toUpperCase();
		set("symbol", upper);
		// Marché pré-rempli d'après le dernier trade sur ce symbole.
		const known = symbols.data?.find((s) => s.symbol === upper);
		if (known?.assetClass && !form.assetClass)
			set("assetClass", known.assetClass);
	}

	function onAmount(value: string) {
		// Un « - » tapé au début vaut « Perte » (le clavier mobile n'a souvent pas de signe moins).
		if (/^\s*[-−]/.test(value)) {
			set("outcome", "loss");
			set("amount", value.replace(/^\s*[-−]\s*/, ""));
		} else {
			set("amount", value);
		}
	}

	function validate() {
		const e: Record<string, string> = {};
		if (!form.accountId) e.accountId = "Choisis un compte.";
		if (!form.symbol.trim()) e.symbol = "Indique le symbole.";
		if (!form.openedAt) e.openedAt = "Indique la date du trade.";
		if (closed) {
			if (amount === null) e.amount = "Indique le résultat du trade.";
			else if (Number.isNaN(amount)) e.amount = "Montant invalide.";
		}
		const numbers: NumberField[] = [
			"fees",
			"quantity",
			"entryPrice",
			"exitPrice",
			"stopLoss",
			"takeProfit",
		];
		for (const key of numbers) {
			const v = parseDecimal(form[key]);
			if (v !== null && Number.isNaN(v)) e[key] = "Nombre invalide.";
		}
		const quantity = parseDecimal(form.quantity);
		if (quantity !== null && quantity <= 0) e.quantity = "Taille invalide.";
		if (
			closed &&
			form.closedAt &&
			form.openedAt &&
			new Date(form.closedAt) < new Date(form.openedAt)
		)
			e.closedAt = "La clôture doit être après l'ouverture.";
		return e;
	}

	function payload(): TradeInput {
		const n = (key: NumberField) => parseDecimal(form[key]);
		return {
			accountId: form.accountId,
			symbol: form.symbol.trim(),
			side: form.side,
			assetClass: form.assetClass || null,
			status: form.status,
			openedAt: new Date(form.openedAt).toISOString(),
			closedAt:
				closed && form.closedAt ? new Date(form.closedAt).toISOString() : null,
			quantity: n("quantity"),
			entryPrice: n("entryPrice"),
			exitPrice: closed ? n("exitPrice") : null,
			stopLoss: n("stopLoss"),
			takeProfit: n("takeProfit"),
			grossPnl: closed ? gross : null,
			fees: n("fees") ?? 0,
			tz: browserTimezone(),
			notes: form.notes.trim() || null,
			emotionBefore: form.emotionBefore,
			emotionAfter: closed ? form.emotionAfter : null,
			emotionIntensity: form.emotionIntensity,
			followedPlan: form.followedPlan,
			stopPlaced: form.stopPlaced,
			sizeRespected: form.sizeRespected,
			exitAsPlanned: closed ? form.exitAsPlanned : null,
			mistakes: form.mistakes,
			setupId: form.setupId || null,
			rulesFollowed: form.setupId ? form.rulesFollowed : [],
		};
	}

	async function save(again: boolean) {
		const e = validate();
		setErrors(e);
		if (Object.keys(e).length) {
			// Une erreur dans « Prix et taille » : on ouvre la section pour la montrer.
			if (DETAIL_FIELDS.some((k) => e[k])) setDetails(true);
			toast.error("Vérifie les champs en rouge.");
			return;
		}
		try {
			const saved = trade
				? await update.mutateAsync({ id: trade.id, ...payload() })
				: await create.mutateAsync(payload());
			storage.set(LAST_ACCOUNT_KEY, form.accountId);
			// Le succès d'abord : les avertissements qui suivent passent au-dessus de la pile.
			toast.success(
				trade
					? "Trade modifié"
					: again
						? `${form.symbol} enregistré. Au suivant !`
						: "Trade enregistré",
			);
			// Nouveau trade : les captures choisies partent maintenant qu'il existe.
			if (!trade && pendingCaptures.length) {
				const failed = await sendPendingCaptures(saved.id, pendingCaptures);
				setPendingCaptures([]);
				if (failed)
					toast.warning(
						failed > 1
							? `${failed} captures n'ont pas pu être envoyées`
							: "Une capture n'a pas pu être envoyée",
						{ description: "Ouvre le trade pour les ajouter à nouveau." },
					);
			}
			// Alerte : ce trade enfreint une ou plusieurs de tes règles.
			if (saved.violations.length) {
				toast.warning(
					saved.violations.length > 1
						? `Ce trade enfreint ${saved.violations.length} de tes règles`
						: "Ce trade enfreint une de tes règles",
					{
						description: saved.violations
							.map((v) => `${v.rule} : ${v.message}.`)
							.join(" "),
						duration: 10_000,
					},
				);
			}
			// Challenge ou compte financé : la marge avant une règle de la firme fond.
			for (const alert of saved.propAlerts)
				toast.warning(alert, { duration: 12_000 });
			// Tout ce qui dépend des trades (liste, stats, comptes) se recharge en arrière-plan.
			void queryClient.invalidateQueries();
			if (trade) {
				router.push("/trades");
			} else if (again) {
				setForm({
					...emptyForm(form.accountId),
					side: form.side,
					assetClass: form.assetClass,
					setupId: form.setupId,
				});
				setErrors({});
				symbolRef.current?.focus();
				window.scrollTo({ top: 0, behavior: "smooth" });
			} else {
				router.push("/trades");
			}
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Enregistrement impossible.",
			);
		}
	}

	async function destroy() {
		if (!trade) return;
		if (
			!window.confirm(`Supprimer ce trade ${trade.symbol} ? C'est définitif.`)
		)
			return;
		try {
			await remove.mutateAsync({ id: trade.id });
			toast.success("Trade supprimé");
			router.push("/trades");
			// Sans recharger ce trade-ci : il n'existe plus.
			const deleted = trpc.trades.get.queryKey({ id: trade.id });
			void queryClient.invalidateQueries({
				predicate: (q) =>
					JSON.stringify(q.queryKey) !== JSON.stringify(deleted),
			});
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Suppression impossible.",
			);
		}
	}

	const pending = create.isPending || update.isPending || remove.isPending;

	const numberInput = (key: NumberField, label: string, placeholder = "") => (
		<Field label={label} htmlFor={`f-${key}`} error={errors[key]} optional>
			<input
				id={`f-${key}`}
				className={input}
				inputMode="decimal"
				autoComplete="off"
				placeholder={placeholder}
				value={form[key]}
				aria-invalid={!!errors[key]}
				onChange={(e) => set(key, e.target.value)}
			/>
		</Field>
	);

	return (
		<form
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				void save(false);
			}}
		>
			<Link
				href="/trades"
				className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1.5 text-sm font-medium"
			>
				<ArrowLeft className="size-4" />
				Trades
			</Link>
			<PageHeader
				title={title}
				description={
					trade
						? trade.source === "file"
							? trade.emotionBefore === null
								? "Importé depuis un fichier. Remplis le check-in émotionnel pour obtenir son score."
								: "Importé depuis un fichier."
							: undefined
						: "Seuls le compte, le symbole, le sens, la date et le résultat sont obligatoires."
				}
			/>

			{/* Avant de saisir un nouveau trade : une limite est-elle déjà atteinte ? */}
			{!trade && <RulesToday variant="banner" className="mb-6" />}

			<div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
				<div className="space-y-6">
					{/* L'essentiel */}
					<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
						<div className="grid gap-4 sm:grid-cols-2">
							<Field
								label="Compte"
								htmlFor="f-account"
								error={errors.accountId}
							>
								<select
									id="f-account"
									className={select}
									value={form.accountId}
									onChange={(e) => set("accountId", e.target.value)}
								>
									{accounts.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.currency})
										</option>
									))}
								</select>
							</Field>
							<Field label="Symbole" htmlFor="f-symbol" error={errors.symbol}>
								<input
									id="f-symbol"
									ref={symbolRef}
									className={cn(input, "uppercase placeholder:normal-case")}
									list="known-symbols"
									autoComplete="off"
									maxLength={30}
									placeholder="NAS100, EURUSD, BTCUSD…"
									value={form.symbol}
									aria-invalid={!!errors.symbol}
									onChange={(e) => onSymbol(e.target.value)}
								/>
								<datalist id="known-symbols">
									{symbols.data?.map((s) => (
										<option key={s.symbol} value={s.symbol} />
									))}
								</datalist>
							</Field>
						</div>

						<div className="flex flex-wrap gap-x-8 gap-y-4">
							<Field label="Sens">
								<Segmented
									label="Sens"
									value={form.side}
									onChange={(v) => set("side", v)}
									options={SIDES}
								/>
							</Field>
							<Field label="Statut">
								<Segmented
									label="Statut"
									value={form.status}
									onChange={(v) => set("status", v)}
									options={[
										{ value: "closed", label: "Clôturé" },
										{ value: "open", label: "En cours" },
									]}
								/>
							</Field>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field
								label={closed ? "Ouverture" : "Date d'ouverture"}
								htmlFor="f-opened"
								error={errors.openedAt}
							>
								<input
									id="f-opened"
									type="datetime-local"
									className={input}
									value={form.openedAt}
									aria-invalid={!!errors.openedAt}
									onChange={(e) => set("openedAt", e.target.value)}
								/>
							</Field>
							{closed && (
								<Field
									label="Clôture"
									htmlFor="f-closed"
									optional
									error={errors.closedAt}
									hint="Sinon le trade est daté de son ouverture."
								>
									<input
										id="f-closed"
										type="datetime-local"
										className={input}
										value={form.closedAt}
										min={form.openedAt}
										aria-invalid={!!errors.closedAt}
										onChange={(e) => set("closedAt", e.target.value)}
									/>
								</Field>
							)}
						</div>

						{closed && (
							<div className="grid gap-4 sm:grid-cols-2">
								<Field
									label="Résultat"
									htmlFor="f-amount"
									error={errors.amount}
									hint="Le gain ou la perte affiché par ta plateforme."
								>
									<div className="flex gap-2">
										<Segmented
											label="Gain ou perte"
											value={form.outcome}
											onChange={(v) => set("outcome", v)}
											options={[
												{ value: "gain", label: "Gain" },
												{ value: "loss", label: "Perte" },
											]}
										/>
										<div className="relative flex-1">
											<input
												id="f-amount"
												className={cn(input, "pr-12")}
												inputMode="decimal"
												autoComplete="off"
												placeholder="250"
												value={form.amount}
												aria-invalid={!!errors.amount}
												onChange={(e) => onAmount(e.target.value)}
											/>
											<span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
												{currency}
											</span>
										</div>
									</div>
								</Field>
								<Field
									label="Frais"
									htmlFor="f-fees"
									optional
									error={errors.fees}
									hint="Commission et swap, déduits du résultat."
								>
									<div className="relative">
										<input
											id="f-fees"
											className={cn(input, "pr-12")}
											inputMode="decimal"
											autoComplete="off"
											placeholder="0"
											value={form.fees}
											aria-invalid={!!errors.fees}
											onChange={(e) => set("fees", e.target.value)}
										/>
										<span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
											{currency}
										</span>
									</div>
								</Field>
							</div>
						)}
					</section>

					{/* Stratégie : ses règles cochées comptent dans la discipline */}
					{setups.isSuccess && (
						<section className={cn(card, "space-y-4 p-5 sm:p-6")}>
							<div>
								<h2 className="font-bold">
									Stratégie{" "}
									<span className="text-muted-foreground text-sm font-normal">
										(facultatif)
									</span>
								</h2>
								{setups.data.length > 0 && (
									<p className="text-muted-foreground text-sm">
										Coche les règles de ton setup que tu as vraiment respectées.
									</p>
								)}
							</div>
							<SetupPicker
								options={setups.data}
								setupId={form.setupId}
								rulesFollowed={form.rulesFollowed}
								onChange={(next) => setForm((f) => ({ ...f, ...next }))}
							/>
						</section>
					)}

					{/* Check-in émotionnel : c'est lui qui calcule le score */}
					<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
						<div>
							<h2 className="font-bold">Check-in émotionnel</h2>
							<p className="text-muted-foreground text-sm">
								15 secondes pour calculer ton score sur 100. Sois honnête :
								c'est ce qui révèle ce que tes émotions te coûtent.
							</p>
						</div>
						<Field label="Avant d'entrer, tu te sentais…">
							<EmotionPicker
								value={form.emotionBefore}
								onChange={(v) => set("emotionBefore", v)}
							/>
						</Field>
						<Field label="Intensité de cette émotion">
							<IntensityPicker
								value={form.emotionIntensity}
								onChange={(v) => set("emotionIntensity", v)}
							/>
						</Field>
						<div className="border-border divide-border divide-y border-t">
							<YesNo
								label="J'ai suivi mon plan"
								hint="Le trade correspondait à ce que tu avais prévu."
								value={form.followedPlan}
								onChange={(v) => set("followedPlan", v)}
							/>
							<YesNo
								label="Stop placé dès l'entrée"
								hint={
									stopFromPrice ? "Déduit du stop loss renseigné." : undefined
								}
								value={form.stopPlaced ?? (stopFromPrice ? true : null)}
								onChange={(v) => set("stopPlaced", v)}
							/>
							<YesNo
								label="Taille prévue respectée"
								value={form.sizeRespected}
								onChange={(v) => set("sizeRespected", v)}
							/>
							{closed && (
								<YesNo
									label="Sortie conforme au plan"
									hint="Stop, objectif ou règle de sortie, pas un coup de tête."
									value={form.exitAsPlanned}
									onChange={(v) => set("exitAsPlanned", v)}
								/>
							)}
						</div>
						{closed && (
							<Field label="Après la sortie, tu te sens…" optional>
								<AfterPicker
									value={form.emotionAfter}
									onChange={(v) => set("emotionAfter", v)}
								/>
							</Field>
						)}
					</section>

					{/* Erreurs commises : ce qu'elles coûtent apparaît dans « Coût des émotions » */}
					<section className={cn(card, "space-y-4 p-5 sm:p-6")}>
						<div>
							<h2 className="font-bold">
								Erreurs commises{" "}
								<span className="text-muted-foreground text-sm font-normal">
									(facultatif)
								</span>
							</h2>
							<p className="text-muted-foreground text-sm">
								Coche ce qui a dérapé. Tu verras combien chaque erreur te coûte.
							</p>
						</div>
						<MistakesPicker
							value={form.mistakes}
							onChange={(v) => set("mistakes", v)}
						/>
					</section>

					{/* Détails facultatifs */}
					<section className={cn(card, "p-5 sm:p-6")}>
						<button
							type="button"
							className="flex w-full items-center justify-between text-left"
							aria-expanded={details}
							onClick={() => setDetails((d) => !d)}
						>
							<span>
								<span className="block font-bold">Prix et taille</span>
								<span className="text-muted-foreground block text-sm">
									Facultatif. Avec l'entrée, la sortie et le stop, on calcule
									ton R.
								</span>
							</span>
							<span className="text-primary text-sm font-semibold">
								{details ? "Masquer" : "Ajouter"}
							</span>
						</button>
						{details && (
							<div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								<Field label="Marché" htmlFor="f-asset" optional>
									<select
										id="f-asset"
										className={select}
										value={form.assetClass}
										onChange={(e) =>
											set("assetClass", e.target.value as Form["assetClass"])
										}
									>
										<option value="">—</option>
										{ASSET_CLASSES.map((a) => (
											<option key={a.value} value={a.value}>
												{a.label}
											</option>
										))}
									</select>
								</Field>
								{numberInput("quantity", "Taille", "Lots, contrats…")}
								{numberInput("entryPrice", "Prix d'entrée")}
								{closed && numberInput("exitPrice", "Prix de sortie")}
								{numberInput("stopLoss", "Stop loss")}
								{numberInput("takeProfit", "Take profit")}
							</div>
						)}
					</section>

					<CapturesField
						tradeId={trade?.id}
						saved={trade?.captures ?? []}
						pending={pendingCaptures}
						onPending={setPendingCaptures}
					/>

					{/* Notes */}
					<section className={cn(card, "p-5 sm:p-6")}>
						<Field
							label="Notes"
							htmlFor="f-notes"
							optional
							hint="Pourquoi tu as pris ce trade, comment tu l'as géré, ce que tu ressentais."
						>
							<textarea
								id="f-notes"
								className={cn(input, "h-auto min-h-28 py-2.5")}
								maxLength={5000}
								value={form.notes}
								onChange={(e) => set("notes", e.target.value)}
							/>
						</Field>
					</section>
				</div>

				{/* Récapitulatif et actions */}
				<aside className={cn(card, "space-y-4 p-5 lg:sticky lg:top-24")}>
					<div>
						<p className="text-muted-foreground text-sm">
							{closed ? "Résultat net" : "Trade en cours"}
						</p>
						{closed ? (
							<p
								className={cn(
									"mt-1 text-3xl font-extrabold tracking-tight",
									pnlTone(net),
								)}
							>
								{net === null ? "—" : money(net, currency, { signed: true })}
							</p>
						) : (
							<p className="mt-1 text-sm">
								Le résultat se renseigne à la clôture du trade.
							</p>
						)}
						{closed &&
							fees !== null &&
							!Number.isNaN(fees) &&
							fees !== 0 &&
							gross !== null && (
								<p className="text-muted-foreground mt-1 text-xs">
									{money(gross, currency, { signed: true })} −{" "}
									{money(fees, currency)} de frais
								</p>
							)}
					</div>
					{r !== null && (
						<div className="border-border border-t pt-4">
							<p className="text-muted-foreground text-sm">R multiple</p>
							<p className={cn("mt-1 text-xl font-bold", pnlTone(r))}>
								{rMultiple(r)}
							</p>
							<p className="text-muted-foreground mt-0.5 text-xs">
								Résultat rapporté au risque pris jusqu'au stop.
							</p>
							{gross !== null &&
								gross !== 0 &&
								r !== 0 &&
								gross > 0 !== r > 0 && (
									<p
										className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
										role="status"
									>
										Les prix indiquent un trade {r > 0 ? "gagnant" : "perdant"},
										mais le résultat est {gross > 0 ? "un gain" : "une perte"}.
										Vérifie le sens et les prix.
									</p>
								)}
						</div>
					)}
					<div className="border-border border-t pt-4">
						<ScorePanel score={score} />
					</div>
					<div className="border-border flex flex-col gap-2 border-t pt-4">
						<button type="submit" className={buttonPrimary} disabled={pending}>
							{trade ? "Enregistrer les modifications" : "Enregistrer le trade"}
						</button>
						{!trade && (
							<button
								type="button"
								className={buttonSecondary}
								disabled={pending}
								onClick={() => void save(true)}
							>
								Enregistrer et en ajouter un autre
							</button>
						)}
						{trade && (
							<button
								type="button"
								className={buttonDanger}
								disabled={pending}
								onClick={() => void destroy()}
							>
								<Trash2 className="size-4" />
								Supprimer le trade
							</button>
						)}
					</div>
				</aside>
			</div>
		</form>
	);
}
