"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	Archive,
	ArchiveRestore,
	Pencil,
	Plus,
	Trash2,
	Upload,
	Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { money, number, parseDecimal, pnlTone } from "@/lib/format";
import { ESSENTIEL_MAX_ACCOUNTS, usePlan } from "@/lib/plan";
import {
	ACCOUNT_KINDS,
	type Account,
	type AccountInput,
	browserTimezone,
	CURRENCIES,
	kindLabel,
	type PropRules,
	type PropStatusRow,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { ProBadge, UpgradeLink } from "./pro-lock";
import { PropSummary } from "./prop-tracker";

import {
	buttonGhost,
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

export function AccountsManager() {
	const trpc = useTRPC();
	const router = useRouter();
	const queryClient = useQueryClient();
	const params = useSearchParams();
	const { isPro } = usePlan();
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const prop = useQuery({
		...trpc.accounts.prop.queryOptions({ tz: browserTimezone() }),
		// Suivi prop firm : offre Pro seulement.
		enabled: isPro,
	});
	const [editing, setEditing] = useState<string | null>(
		params.get("nouveau") ? "new" : null,
	);

	const refresh = () => queryClient.invalidateQueries();
	const archive = useMutation(
		trpc.accounts.setArchived.mutationOptions({ onSuccess: refresh }),
	);
	const remove = useMutation(
		trpc.accounts.remove.mutationOptions({ onSuccess: refresh }),
	);

	const list = accounts.data ?? [];
	const isFirst = accounts.isSuccess && list.length === 0;
	// Offre Essentiel : un seul compte actif (les comptes archivés restent).
	const atLimit =
		!isPro && list.filter((a) => !a.archived).length >= ESSENTIEL_MAX_ACCOUNTS;

	return (
		<div>
			<PageHeader
				title="Comptes"
				description="Tes comptes de trading&nbsp;: perso, challenges et comptes financés de prop firm."
				actions={
					editing !== "new" &&
					!isFirst && (
						<button
							type="button"
							className={buttonPrimary}
							onClick={() => setEditing("new")}
						>
							<Plus className="size-4" />
							Nouveau compte
						</button>
					)
				}
			/>

			{editing === "new" && atLimit && (
				<div className={cn(card, "mb-6 p-5 sm:p-6")}>
					<h2 className="flex items-center gap-2 text-lg font-bold">
						Des comptes illimités avec Pro
						<ProBadge />
					</h2>
					<p className="text-muted-foreground mt-1 max-w-2xl text-sm">
						L'offre Essentiel comprend 1 compte actif. Pour en ouvrir un autre,
						archive ton compte actuel (ses trades restent dans tes
						statistiques), ou passe à Pro pour suivre en même temps ton compte
						perso, tes challenges et tes comptes financés.
					</p>
					<div className="mt-4 flex flex-wrap gap-2">
						<UpgradeLink />
						<button
							type="button"
							className={buttonSecondary}
							onClick={() => setEditing(null)}
						>
							Annuler
						</button>
					</div>
				</div>
			)}

			{((editing === "new" && !atLimit) || isFirst) && (
				<div className={cn(card, "mb-6 p-5 sm:p-6")}>
					<h2 className="text-lg font-bold">
						{isFirst ? "Crée ton premier compte" : "Nouveau compte"}
					</h2>
					<p className="text-muted-foreground mb-5 text-sm">
						Un compte regroupe tes trades. Tu peux en créer un par broker ou par
						challenge.
					</p>
					<AccountForm
						onCancel={isFirst ? undefined : () => setEditing(null)}
						onSaved={() => {
							setEditing(null);
							refresh();
							toast.success("Compte créé", {
								action: {
									label: "Ajouter un trade",
									onClick: () => router.push("/trades/nouveau"),
								},
							});
						}}
					/>
				</div>
			)}

			{accounts.isPending && (
				<div className="grid gap-4 md:grid-cols-2">
					{[0, 1].map((i) => (
						<div
							key={i}
							className="bg-muted/60 h-44 animate-pulse rounded-2xl"
						/>
					))}
				</div>
			)}

			{accounts.isError && (
				<EmptyState
					icon={<Wallet className="size-6" />}
					title="Impossible de charger tes comptes"
					description="Vérifie ta connexion puis recharge la page."
				/>
			)}

			<div className="grid gap-4 md:grid-cols-2">
				{list.map((a) =>
					editing === a.id ? (
						<div key={a.id} className={cn(card, "p-5 sm:p-6")}>
							<h2 className="mb-5 text-lg font-bold">Modifier le compte</h2>
							<AccountForm
								account={a}
								onCancel={() => setEditing(null)}
								onSaved={() => {
									setEditing(null);
									refresh();
									toast.success("Compte modifié");
								}}
							/>
						</div>
					) : (
						<AccountCard
							key={a.id}
							account={a}
							prop={prop.data?.find((p) => p.accountId === a.id)}
							onEdit={() => setEditing(a.id)}
							onArchive={() =>
								archive.mutate(
									{ id: a.id, archived: !a.archived },
									{
										onSuccess: () =>
											toast.success(
												a.archived ? "Compte réactivé" : "Compte archivé",
											),
										// Ex. : réactiver un 2e compte en offre Essentiel.
										onError: (error) => toast.error(error.message),
									},
								)
							}
							onDelete={() => {
								const trades =
									a.tradeCount === 0
										? ""
										: ` et ses ${a.tradeCount} trade${a.tradeCount > 1 ? "s" : ""}`;
								if (
									window.confirm(
										`Supprimer « ${a.name} »${trades} ? C'est définitif.`,
									)
								) {
									remove.mutate(
										{ id: a.id },
										{ onSuccess: () => toast.success("Compte supprimé") },
									);
								}
							}}
						/>
					),
				)}
			</div>
		</div>
	);
}

function AccountCard({
	account: a,
	prop,
	onEdit,
	onArchive,
	onDelete,
}: {
	account: Account;
	prop?: PropStatusRow;
	onEdit: () => void;
	onArchive: () => void;
	onDelete: () => void;
}) {
	return (
		<div className={cn(card, "flex flex-col p-5", a.archived && "opacity-70")}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="truncate text-lg font-bold">{a.name}</p>
					<p className="text-muted-foreground text-sm">
						{kindLabel(a.kind)}
						{a.broker && ` · ${a.broker}`} · {a.currency}
					</p>
				</div>
				{a.archived && (
					<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold">
						Archivé
					</span>
				)}
			</div>

			<dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
				<div>
					<dt className="text-muted-foreground text-xs">Solde</dt>
					<dd className="mt-0.5 font-bold">{money(a.balance, a.currency)}</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs">Résultat</dt>
					<dd className={cn("mt-0.5 font-bold", pnlTone(a.netPnl))}>
						{money(a.netPnl, a.currency, { signed: true })}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs">Trades</dt>
					<dd className="mt-0.5 font-bold">{number(a.tradeCount)}</dd>
				</div>
			</dl>
			{prop && <PropSummary status={prop} />}

			<div className="border-border mt-5 flex flex-wrap items-center gap-1 border-t pt-3">
				<Link
					href={`/trades?compte=${a.id}`}
					className={cn(buttonGhost, "text-primary hover:text-primary")}
				>
					Voir les trades
				</Link>
				{!a.archived && (
					<Link
						href={`/import?compte=${a.id}` as Route}
						className={buttonGhost}
					>
						<Upload className="size-4" />
						<span className="hidden sm:inline">Importer</span>
					</Link>
				)}
				<div className="ml-auto flex gap-1">
					<button
						type="button"
						className={buttonGhost}
						onClick={onEdit}
						aria-label={`Modifier ${a.name}`}
					>
						<Pencil className="size-4" />
						<span className="hidden sm:inline">Modifier</span>
					</button>
					<button
						type="button"
						className={buttonGhost}
						onClick={onArchive}
						aria-label={
							a.archived ? `Réactiver ${a.name}` : `Archiver ${a.name}`
						}
					>
						{a.archived ? (
							<ArchiveRestore className="size-4" />
						) : (
							<Archive className="size-4" />
						)}
						<span className="hidden sm:inline">
							{a.archived ? "Réactiver" : "Archiver"}
						</span>
					</button>
					<button
						type="button"
						className={cn(buttonGhost, "hover:text-loss")}
						onClick={onDelete}
						aria-label={`Supprimer ${a.name}`}
					>
						<Trash2 className="size-4" />
					</button>
				</div>
			</div>
		</div>
	);
}

function AccountForm({
	account,
	onSaved,
	onCancel,
}: {
	account?: Account;
	onSaved: () => void;
	onCancel?: () => void;
}) {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const create = useMutation(trpc.accounts.create.mutationOptions());
	const update = useMutation(trpc.accounts.update.mutationOptions());
	const [name, setName] = useState(account?.name ?? "");
	const [kind, setKind] = useState<AccountInput["kind"]>(
		account?.kind ?? "personal",
	);
	const [broker, setBroker] = useState(account?.broker ?? "");
	const [currency, setCurrency] = useState<AccountInput["currency"]>(
		(account?.currency as AccountInput["currency"]) ?? "USD",
	);
	const [balance, setBalance] = useState(
		account ? String(account.initialBalance).replace(".", ",") : "",
	);
	const [rules, setRules] = useState<RulesForm>(() =>
		rulesForm(account?.propRules ?? null),
	);
	const isProp = kind === "prop_challenge" || kind === "prop_funded";
	const [errors, setErrors] = useState<Record<string, string>>({});
	const pending = create.isPending || update.isPending;

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		const initialBalance = parseDecimal(balance) ?? 0;
		const next: Record<string, string> = {};
		if (!name.trim()) next.name = "Donne un nom au compte.";
		if (Number.isNaN(initialBalance) || initialBalance < 0)
			next.balance = "Montant invalide.";
		// En Essentiel, pas de règles prop firm (le serveur garde celles déjà là).
		const propRules = isProp && isPro ? parseRules(rules, next) : null;
		if (
			propRules &&
			initialBalance <= 0 &&
			[propRules.profitTarget, propRules.dailyLoss, propRules.maxLoss].some(
				(l) => l?.unit === "pct",
			)
		)
			next.balance =
				"Indique le capital : les règles en % se calculent dessus.";
		setErrors(next);
		if (Object.keys(next).length) return;

		const values: AccountInput = {
			name: name.trim(),
			kind,
			broker: broker.trim() || null,
			currency,
			initialBalance,
			propRules,
		};
		try {
			if (account) await update.mutateAsync({ id: account.id, ...values });
			else await create.mutateAsync(values);
			onSaved();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Enregistrement impossible.",
			);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-5" noValidate>
			<Field label="Type de compte">
				<div className="grid grid-cols-2 gap-2">
					{ACCOUNT_KINDS.map((k) => (
						<button
							key={k.value}
							type="button"
							aria-pressed={kind === k.value}
							onClick={() => setKind(k.value)}
							className={cn(
								"rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition",
								kind === k.value
									? "border-primary bg-primary/5 text-primary"
									: "border-border hover:bg-muted",
							)}
						>
							{k.label}
						</button>
					))}
				</div>
			</Field>

			<div className="grid gap-4 sm:grid-cols-2">
				<Field label="Nom du compte" htmlFor="acc-name" error={errors.name}>
					<input
						id="acc-name"
						className={input}
						value={name}
						maxLength={60}
						placeholder="FTMO 100k, Compte IC Markets…"
						aria-invalid={!!errors.name}
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>
				<Field label="Broker ou prop firm" htmlFor="acc-broker" optional>
					<input
						id="acc-broker"
						className={input}
						value={broker}
						maxLength={60}
						placeholder="FTMO, IC Markets…"
						onChange={(e) => setBroker(e.target.value)}
					/>
				</Field>
				<Field label="Devise" htmlFor="acc-currency">
					<select
						id="acc-currency"
						className={select}
						value={currency}
						onChange={(e) =>
							setCurrency(e.target.value as AccountInput["currency"])
						}
					>
						{CURRENCIES.map((c) => (
							<option key={c} value={c}>
								{c}
							</option>
						))}
					</select>
				</Field>
				<Field
					label="Capital de départ"
					htmlFor="acc-balance"
					optional
					hint="Sert à calculer le solde du compte."
					error={errors.balance}
				>
					<input
						id="acc-balance"
						className={input}
						inputMode="decimal"
						value={balance}
						placeholder="100 000"
						aria-invalid={!!errors.balance}
						onChange={(e) => setBalance(e.target.value)}
					/>
				</Field>
			</div>

			{isProp && isPro && (
				<PropRulesFields
					value={rules}
					onChange={setRules}
					errors={errors}
					currency={currency}
					challenge={kind === "prop_challenge"}
				/>
			)}
			{isProp && !isPro && (
				<div className="border-input flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-4">
					<p className="min-w-0 flex-1 text-sm">
						<span className="flex items-center gap-2 font-semibold">
							Suivi du challenge
							<ProBadge />
						</span>
						<span className="text-muted-foreground">
							Objectif, perte max du jour et perte max : l'app te prévient avant
							que tu ne grilles ton challenge.
						</span>
					</p>
					<UpgradeLink className="h-9" />
				</div>
			)}

			<div className="flex flex-wrap gap-2">
				<button type="submit" className={buttonPrimary} disabled={pending}>
					{pending
						? "Enregistrement…"
						: account
							? "Enregistrer"
							: "Créer le compte"}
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

// ---------------------------------------------------------------------------
// Règles de la prop firm (challenge ou compte financé)

type LimitForm = { value: string; unit: "pct" | "amount" };
type RulesForm = {
	profitTarget: LimitForm;
	dailyLoss: LimitForm;
	maxLoss: LimitForm;
	maxLossMode: PropRules["maxLossMode"];
	minDays: string;
	consistency: string;
};
type LimitKey = "profitTarget" | "dailyLoss" | "maxLoss";

const text = (n: number | undefined) =>
	n === undefined ? "" : String(n).replace(".", ",");

function rulesForm(r: PropRules | null): RulesForm {
	const limit = (l: PropRules[LimitKey] | undefined): LimitForm => ({
		value: text(l?.value),
		unit: l?.unit ?? "pct",
	});
	return {
		profitTarget: limit(r?.profitTarget),
		dailyLoss: limit(r?.dailyLoss),
		maxLoss: limit(r?.maxLoss),
		maxLossMode: r?.maxLossMode ?? "static",
		minDays: text(r?.minDays ?? undefined),
		consistency: text(r?.consistency ?? undefined),
	};
}

/** Formulaire → règles (null si aucune n'est remplie). Les erreurs vont dans `errors`. */
function parseRules(
	f: RulesForm,
	errors: Record<string, string>,
): PropRules | null {
	const limit = (key: LimitKey) => {
		const v = parseDecimal(f[key].value);
		if (v === null) return null;
		if (Number.isNaN(v) || v <= 0) errors[key] = "Nombre invalide.";
		else if (f[key].unit === "pct" && v > 100) errors[key] = "100 % maximum.";
		else return { value: v, unit: f[key].unit };
		return null;
	};
	const whole = (key: "minDays" | "consistency", max: number) => {
		const v = parseDecimal(f[key]);
		if (v === null) return null;
		if (Number.isNaN(v) || !Number.isInteger(v) || v < 1 || v > max) {
			errors[key] = `Nombre entier de 1 à ${max}.`;
			return null;
		}
		return v;
	};
	const rules: PropRules = {
		profitTarget: limit("profitTarget"),
		dailyLoss: limit("dailyLoss"),
		maxLoss: limit("maxLoss"),
		maxLossMode: f.maxLossMode,
		minDays: whole("minDays", 365),
		consistency: whole("consistency", 100),
	};
	const any =
		rules.profitTarget ||
		rules.dailyLoss ||
		rules.maxLoss ||
		rules.minDays ||
		rules.consistency;
	return any ? rules : null;
}

function PropRulesFields({
	value: f,
	onChange,
	errors,
	currency,
	challenge,
}: {
	value: RulesForm;
	onChange: (next: RulesForm) => void;
	errors: Record<string, string>;
	currency: string;
	challenge: boolean;
}) {
	const limitField = (key: LimitKey, label: string, hint?: string) => (
		<Field
			label={label}
			htmlFor={`prop-${key}`}
			optional
			hint={hint}
			error={errors[key]}
		>
			<div className="flex gap-2">
				<input
					id={`prop-${key}`}
					className={cn(input, "min-w-0")}
					inputMode="decimal"
					autoComplete="off"
					placeholder={f[key].unit === "pct" ? "5" : "2 500"}
					value={f[key].value}
					aria-invalid={!!errors[key]}
					onChange={(e) =>
						onChange({ ...f, [key]: { ...f[key], value: e.target.value } })
					}
				/>
				{/* Le sélecteur garde sa largeur : c'est le champ qui rétrécit. */}
				<div className="shrink-0 self-center">
					<Segmented
						label={`Unité : ${label}`}
						size="sm"
						value={f[key].unit}
						onChange={(unit) => onChange({ ...f, [key]: { ...f[key], unit } })}
						options={[
							{ value: "pct", label: "%" },
							{ value: "amount", label: currency },
						]}
					/>
				</div>
			</div>
		</Field>
	);

	return (
		<fieldset className="border-border space-y-4 rounded-xl border p-4">
			<legend className="px-1 text-sm font-bold">Règles de ta prop firm</legend>
			<p className="text-muted-foreground -mt-1 text-sm">
				Recopie-les depuis ta prop firm : le tableau de bord te dira en direct
				ce qu'il te reste avant de casser une règle. Les % se calculent sur le
				capital de départ.
			</p>
			<div className="grid gap-4 sm:grid-cols-2">
				{limitField(
					"profitTarget",
					"Objectif de profit",
					challenge ? undefined : "Par exemple pour un retrait.",
				)}
				{limitField("dailyLoss", "Perte max du jour")}
				<div className="space-y-2">
					{limitField("maxLoss", "Perte max totale")}
					<Segmented
						label="Calcul de la perte max totale"
						size="sm"
						value={f.maxLossMode}
						onChange={(maxLossMode) => onChange({ ...f, maxLossMode })}
						options={[
							{ value: "static", label: "Fixe" },
							{ value: "trailing", label: "Suiveuse" },
						]}
					/>
					<p className="text-muted-foreground text-xs">
						{f.maxLossMode === "static"
							? "Depuis le capital de départ."
							: "Suit ton plus haut solde de fin de journée, sans dépasser le capital de départ."}
					</p>
				</div>
				<div className="grid content-start gap-4">
					<Field
						label="Jours de trading minimum"
						htmlFor="prop-minDays"
						optional
						error={errors.minDays}
					>
						<input
							id="prop-minDays"
							className={input}
							inputMode="numeric"
							placeholder="4"
							value={f.minDays}
							aria-invalid={!!errors.minDays}
							onChange={(e) => onChange({ ...f, minDays: e.target.value })}
						/>
					</Field>
					<Field
						label="Règle de cohérence"
						htmlFor="prop-consistency"
						optional
						hint="Ton meilleur jour ne doit pas dépasser ce % du profit total."
						error={errors.consistency}
					>
						<div className="relative">
							<input
								id="prop-consistency"
								className={cn(input, "pr-8")}
								inputMode="numeric"
								placeholder="40"
								value={f.consistency}
								aria-invalid={!!errors.consistency}
								onChange={(e) =>
									onChange({ ...f, consistency: e.target.value })
								}
							/>
							<span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
								%
							</span>
						</div>
					</Field>
				</div>
			</div>
		</fieldset>
	);
}
