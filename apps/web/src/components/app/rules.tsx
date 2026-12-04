"use client";

import {
	RISKY_EMOTION_CHOICES,
	RULE_PRESETS,
	type RuleParams,
	type RuleType,
} from "@journal-trading/api/rules";
import {
	EMOTION_BEFORE_INFO,
	type EmotionBefore,
} from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { dateTimeLabel, money, parseDecimal, pnlTone } from "@/lib/format";
import { usePlan } from "@/lib/plan";
import { browserTimezone } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";
import { ProLock } from "./pro-lock";
import { LevelIcon } from "./rules-today";
import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	Field,
	input,
	PageHeader,
	select,
} from "./ui";

/** « −320 $ » ou « −320 $ · +40 € » quand plusieurs devises. */
const amounts = (pnl: Record<string, number>) =>
	Object.entries(pnl)
		.map(([currency, v]) => money(v, currency, { signed: true }))
		.join(" · ");

/** Page Règles : réservée à Pro, l'offre Essentiel voit ce qu'elle apporte. */
export function Rules() {
	const { isPro } = usePlan();
	if (isPro) return <RulesManager />;
	return (
		<div>
			<PageHeader
				title="Règles"
				description="Tes règles de trading, et l'alerte avant de les enfreindre."
			/>
			<ProLock
				title="Arrête-toi avant que tes émotions ne décident pour toi"
				description="Fixe tes limites une fois : l'app les surveille à chaque trade, te prévient quand tu t'en approches et te dit stop quand c'est fini pour aujourd'hui."
				points={[
					"Stop après X pertes d'affilée",
					"Perte maximale du jour",
					"Nombre de trades par jour",
					"Ce que chaque écart t'a coûté",
				]}
			/>
		</div>
	);
}

function RulesManager() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const [tz] = useState(browserTimezone);
	const rules = useQuery(trpc.rules.list.queryOptions({ tz }));
	const alerts = useQuery(trpc.rules.alerts.queryOptions({ tz, limit: 20 }));
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const state = useQuery(trpc.onboarding.state.queryOptions());
	const setActive = useMutation(trpc.rules.setActive.mutationOptions());
	const remove = useMutation(trpc.rules.remove.mutationOptions());
	const [adding, setAdding] = useState(false);

	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: trpc.rules.pathKey() });

	const list = rules.data ?? [];
	const struggles = state.data?.profile?.struggles ?? [];
	const showForm = adding || (rules.isSuccess && list.length === 0);

	return (
		<div>
			<PageHeader
				title="Règles"
				description="Tes règles de trading. L'app te prévient quand tu approches d'une limite, et te montre ce que chaque écart t'a coûté."
				actions={
					!showForm && (
						<button
							type="button"
							className={buttonPrimary}
							onClick={() => setAdding(true)}
						>
							<Plus className="size-4" />
							Ajouter une règle
						</button>
					)
				}
			/>

			{showForm && (
				<RuleForm
					struggles={struggles}
					accounts={(accounts.data ?? []).filter((a) => !a.archived)}
					first={list.length === 0}
					onCancel={list.length ? () => setAdding(false) : undefined}
					onCreated={() => {
						setAdding(false);
						void refresh();
						toast.success("Règle ajoutée");
					}}
				/>
			)}

			{rules.isPending && (
				<div className="bg-muted/60 h-48 animate-pulse rounded-2xl" />
			)}

			{list.length > 0 && (
				<div className="grid gap-4 md:grid-cols-2">
					{list.map((r) => (
						<section
							key={r.id}
							className={cn(
								card,
								"flex flex-col p-5",
								!r.active && "opacity-70",
							)}
						>
							<div className="flex items-start justify-between gap-3">
								<div className="min-w-0">
									<p className="font-bold">{r.description}</p>
									<p className="text-muted-foreground text-xs">
										{r.accountName ?? "Tous les comptes"}
									</p>
								</div>
								{!r.active && (
									<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold">
										Désactivée
									</span>
								)}
							</div>

							{r.active && r.status && (
								<p className="mt-3 flex items-start gap-2 text-sm">
									<span className="mt-0.5">
										<LevelIcon level={r.status.level} />
									</span>
									{r.status.message}
								</p>
							)}

							<dl className="border-border mt-4 space-y-1.5 border-t pt-3 text-xs">
								<div className="flex flex-wrap justify-between gap-x-3">
									<dt className="text-muted-foreground">Depuis sa création</dt>
									<dd className="font-semibold">
										{r.since.count === 0 ? (
											"jamais enfreinte"
										) : (
											<>
												enfreinte {r.since.count} fois
												{Object.keys(r.since.pnl).length > 0 && (
													<>
														{" "}
														·{" "}
														<span
															className={pnlTone(Object.values(r.since.pnl)[0])}
														>
															{amounts(r.since.pnl)}
														</span>
													</>
												)}
											</>
										)}
									</dd>
								</div>
								{r.all.count > r.since.count && (
									<div className="flex flex-wrap justify-between gap-x-3">
										<dt className="text-muted-foreground">
											Sur tout ton historique
										</dt>
										<dd className="font-semibold">
											{r.all.count} trades hors règle
											{Object.keys(r.all.pnl).length > 0 && (
												<>
													{" "}
													·{" "}
													<span
														className={pnlTone(Object.values(r.all.pnl)[0])}
													>
														{amounts(r.all.pnl)}
													</span>
												</>
											)}
										</dd>
									</div>
								)}
							</dl>

							<div className="mt-auto flex gap-1 pt-3">
								<button
									type="button"
									className={cn(buttonGhost, "h-8")}
									disabled={setActive.isPending}
									onClick={() =>
										setActive.mutate(
											{ id: r.id, active: !r.active },
											{ onSuccess: () => void refresh() },
										)
									}
								>
									{r.active ? "Désactiver" : "Réactiver"}
								</button>
								<button
									type="button"
									className={cn(buttonGhost, "hover:text-loss ml-auto h-8")}
									aria-label={`Supprimer la règle : ${r.description}`}
									disabled={remove.isPending}
									onClick={() => {
										if (
											window.confirm(
												`Supprimer la règle « ${r.description} » ?`,
											)
										)
											remove.mutate(
												{ id: r.id },
												{
													onSuccess: () => {
														void refresh();
														toast.success("Règle supprimée");
													},
												},
											);
									}}
								>
									<Trash2 className="size-4" />
								</button>
							</div>
						</section>
					))}
				</div>
			)}

			{list.length > 0 && (
				<section className={cn(card, "mt-6 p-5")}>
					<h2 className="font-bold">Dernières alertes</h2>
					<p className="text-muted-foreground text-sm">
						Les trades qui ont enfreint une de tes règles.
					</p>
					{alerts.data && alerts.data.length === 0 && (
						<p className="text-muted-foreground mt-4 text-sm">
							Aucune règle enfreinte pour l'instant. Continue comme ça.
						</p>
					)}
					<ul className="divide-border mt-2 divide-y">
						{alerts.data?.map((a) => (
							<li key={`${a.ruleId}-${a.tradeId}`}>
								<Link
									href={`/trades/${a.tradeId}`}
									className="hover:bg-muted/50 -mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2.5 text-sm"
								>
									<span className="text-muted-foreground w-36 shrink-0 text-xs">
										{dateTimeLabel(a.openedAt)}
									</span>
									<span className="font-semibold">{a.symbol}</span>
									<span className="text-muted-foreground min-w-0 flex-1">
										{a.message} <span className="text-xs">({a.rule})</span>
									</span>
									{a.pnl !== null && (
										<span
											className={cn(
												"font-semibold tabular-nums",
												pnlTone(a.pnl),
											)}
										>
											{money(a.pnl, a.currency, { signed: true })}
										</span>
									)}
								</Link>
							</li>
						))}
					</ul>
				</section>
			)}

			{rules.isError && (
				<EmptyState
					icon={<ShieldCheck className="size-6" />}
					title="Impossible de charger tes règles"
					description="Vérifie ta connexion puis recharge la page."
				/>
			)}
		</div>
	);
}

type Account = { id: string; name: string; currency: string };

function RuleForm({
	struggles,
	accounts,
	first,
	onCancel,
	onCreated,
}: {
	struggles: string[];
	accounts: Account[];
	first: boolean;
	onCancel?: () => void;
	onCreated: () => void;
}) {
	const trpc = useTRPC();
	const create = useMutation(trpc.rules.create.mutationOptions());
	// Les modèles qui combattent tes pièges déclarés passent en premier :
	// d'abord ton piège n°1, puis les autres.
	const relevance = (p: (typeof RULE_PRESETS)[number]) =>
		p.struggles.includes(struggles[0] ?? "")
			? 2
			: p.struggles.some((s) => struggles.includes(s))
				? 1
				: 0;
	const presets = [...RULE_PRESETS].sort((a, b) => relevance(b) - relevance(a));
	const [type, setType] = useState<RuleType>(
		presets[0]?.type ?? "max_trades_per_day",
	);
	const preset = RULE_PRESETS.find((p) => p.type === type);
	const [value, setValue] = useState("");
	const [start, setStart] = useState("09:00");
	const [end, setEnd] = useState("12:00");
	const [emotions, setEmotions] = useState<EmotionBefore[]>([
		"fomo",
		"revenge",
	]);
	const [accountId, setAccountId] = useState("");
	const [error, setError] = useState<string>();

	const numeric: Partial<
		Record<RuleType, { key: string; label: string; unit: string }>
	> = {
		max_trades_per_day: {
			key: "max",
			label: "Nombre de trades maximum",
			unit: "trades",
		},
		max_consecutive_losses: {
			key: "max",
			label: "Nombre de pertes d'affilée",
			unit: "pertes",
		},
		max_daily_loss: {
			key: "amount",
			label: "Perte maximale du jour",
			unit: "",
		},
		cooldown_after_loss: {
			key: "minutes",
			label: "Durée de la pause",
			unit: "min",
		},
	};
	const field = numeric[type];
	const defaultValue = (t: RuleType) => {
		const p = RULE_PRESETS.find((x) => x.type === t)?.params as
			| Record<string, number>
			| undefined;
		const key = numeric[t]?.key;
		return key && p ? String(p[key]) : "";
	};
	const account = accounts.find((a) => a.id === accountId);

	function choose(t: RuleType) {
		setType(t);
		setValue(defaultValue(t));
		setError(undefined);
	}

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		let params: RuleParams[RuleType];
		if (field) {
			const n = parseDecimal(value || defaultValue(type));
			if (n === null || Number.isNaN(n) || n <= 0) {
				setError("Indique une valeur positive.");
				return;
			}
			const v = type === "max_daily_loss" ? n : Math.round(n);
			params = { [field.key]: v } as RuleParams[RuleType];
		} else if (type === "trading_window") {
			if (start === end) {
				setError("Le début et la fin doivent être différents.");
				return;
			}
			params = { start, end };
		} else if (type === "avoid_emotions") {
			if (!emotions.length) {
				setError("Choisis au moins une émotion.");
				return;
			}
			params = { emotions };
		} else params = {};
		setError(undefined);
		try {
			await create.mutateAsync({
				type,
				params,
				accountId: accountId || null,
			} as Parameters<typeof create.mutateAsync>[0]);
			onCreated();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Création impossible.");
		}
	}

	return (
		<form
			onSubmit={submit}
			className={cn(card, "mb-6 space-y-5 p-5 sm:p-6")}
			noValidate
		>
			<div>
				<h2 className="text-lg font-bold">
					{first ? "Pose tes premières règles" : "Nouvelle règle"}
				</h2>
				<p className="text-muted-foreground text-sm">
					Choisis un modèle, ajuste la valeur. L'app te préviendra avant que tu
					ne l'enfreignes, et te montrera ce que chaque écart t'a coûté.
				</p>
			</div>

			<div className="grid gap-2 sm:grid-cols-2">
				{presets.map((p) => {
					const level = relevance(p);
					return (
						<button
							key={p.type}
							type="button"
							aria-pressed={type === p.type}
							onClick={() => choose(p.type)}
							className={cn(
								"rounded-xl border px-3 py-2.5 text-left transition",
								type === p.type
									? "border-primary bg-primary/5"
									: "border-border hover:bg-muted",
							)}
						>
							<span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
								{p.title}
								{level > 0 && (
									<span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[10px] font-semibold">
										{level === 2 ? "Contre ton piège n°1" : "Recommandée"}
									</span>
								)}
							</span>
							<span className="text-muted-foreground block text-xs">
								{p.hint}
							</span>
						</button>
					);
				})}
			</div>

			<div className="grid gap-4 sm:grid-cols-2">
				{field && (
					<Field
						label={field.label}
						htmlFor="rule-value"
						error={error}
						hint={
							type === "max_daily_loss"
								? account
									? `En ${account.currency}.`
									: "Dans la devise de chaque compte."
								: undefined
						}
					>
						<div className="relative">
							<input
								id="rule-value"
								className={cn(input, "pr-16")}
								inputMode="decimal"
								value={value}
								placeholder={defaultValue(type)}
								aria-invalid={!!error}
								onChange={(e) => setValue(e.target.value)}
							/>
							<span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
								{type === "max_daily_loss"
									? (account?.currency ?? "")
									: field.unit}
							</span>
						</div>
					</Field>
				)}
				{type === "trading_window" && (
					<>
						<Field label="De" htmlFor="rule-start" error={error}>
							<input
								id="rule-start"
								type="time"
								className={input}
								value={start}
								onChange={(e) => setStart(e.target.value)}
							/>
						</Field>
						<Field label="À" htmlFor="rule-end" hint="Heure de ton ordinateur.">
							<input
								id="rule-end"
								type="time"
								className={input}
								value={end}
								onChange={(e) => setEnd(e.target.value)}
							/>
						</Field>
					</>
				)}
				{type === "avoid_emotions" && (
					<Field
						label="Émotions interdites"
						error={error}
						className="sm:col-span-2"
					>
						<div className="flex flex-wrap gap-2">
							{RISKY_EMOTION_CHOICES.map((e) => {
								const on = emotions.includes(e);
								return (
									<button
										key={e}
										type="button"
										aria-pressed={on}
										onClick={() =>
											setEmotions((list) =>
												on ? list.filter((x) => x !== e) : [...list, e],
											)
										}
										className={cn(
											"rounded-full border px-3 py-1.5 text-sm font-semibold transition",
											on
												? "border-primary bg-primary/5 text-primary"
												: "border-border hover:bg-muted",
										)}
									>
										{EMOTION_BEFORE_INFO[e].label}
									</button>
								);
							})}
						</div>
					</Field>
				)}
				<Field label="Comptes concernés" htmlFor="rule-account">
					<select
						id="rule-account"
						className={select}
						value={accountId}
						onChange={(e) => setAccountId(e.target.value)}
					>
						<option value="">Tous mes comptes</option>
						{accounts.map((a) => (
							<option key={a.id} value={a.id}>
								{a.name} ({a.currency})
							</option>
						))}
					</select>
				</Field>
			</div>
			{preset && type === "require_stop" && (
				<p className="text-muted-foreground text-sm">
					Vérifiée grâce à la réponse « Stop placé dès l'entrée » du check-in,
					ou au stop loss renseigné.
				</p>
			)}

			<div className="flex flex-wrap gap-2">
				<button
					type="submit"
					className={buttonPrimary}
					disabled={create.isPending}
				>
					{create.isPending ? "Ajout…" : "Ajouter la règle"}
				</button>
				{onCancel && (
					<button type="button" className={buttonSecondary} onClick={onCancel}>
						Annuler
					</button>
				)}
			</div>
		</form>
	);
}
