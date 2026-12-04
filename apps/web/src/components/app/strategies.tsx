"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	CircleCheck,
	CircleX,
	Crosshair,
	LayoutGrid,
	Plus,
	Trash2,
	X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { STRUGGLE_SHORT } from "@/components/onboarding/questions";
import { money, percent, pnlTone, rMultiple } from "@/lib/format";
import type { SetupRow } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { type PnlBarRow, PnlBars } from "./emotions";
import {
	orderedTemplates,
	type StrategyTemplate,
	type TemplateProfile,
	templateTags,
	trapRules,
} from "./strategy-templates";
import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	Field,
	input,
	PageHeader,
} from "./ui";

/** Mêmes limites que le serveur (packages/api/src/setups.ts). */
const MAX_RULES = 15;

/** « +250 $ » ou « +250 $ · −40 € » quand plusieurs devises. */
const amounts = (pnl: Record<string, number>) => {
	const entries = Object.entries(pnl);
	if (entries.length === 0) return "—";
	return entries
		.map(([currency, v]) => money(v, currency, { signed: true }))
		.join(" · ");
};

/** Tone d'un résultat multi-devises : celui de la première devise. */
const toneOf = (pnl: Record<string, number>) =>
	pnlTone(Object.values(pnl)[0] ?? null);

/** Devise unique de toutes les stratégies, ou null s'il y en a plusieurs. */
function singleCurrency(setups: SetupRow[]) {
	const all = new Set(setups.flatMap((s) => Object.keys(s.stats.pnl)));
	return all.size === 1 ? [...all][0] : null;
}

export function Strategies() {
	const trpc = useTRPC();
	const setups = useQuery(trpc.setups.list.queryOptions());
	const [editing, setEditing] = useState<SetupRow | "new" | null>(null);

	const list = setups.data ?? [];
	const showForm = editing !== null || (setups.isSuccess && list.length === 0);
	const currency = singleCurrency(list);
	const ranked: PnlBarRow[] = currency
		? list
				.filter((s) => s.stats.trades > 0)
				.map((s) => ({
					key: s.id,
					label: s.name,
					pnl: s.stats.pnl[currency] ?? 0,
					trades: s.stats.trades,
					wins: s.stats.wins,
					href: `/trades?strategie=${s.id}`,
				}))
				.sort((a, b) => b.pnl - a.pnl)
		: [];

	return (
		<div>
			<PageHeader
				title="Stratégies"
				description="Tes setups et leurs règles. Coche-les à chaque trade : tu vois quelle stratégie te rapporte, et ce que te coûte une règle sautée."
				actions={
					!showForm && (
						<button
							type="button"
							className={buttonPrimary}
							onClick={() => setEditing("new")}
						>
							<Plus className="size-4" />
							Nouvelle stratégie
						</button>
					)
				}
			/>

			{showForm && (
				<SetupForm
					key={editing && editing !== "new" ? editing.id : "new"}
					setup={editing && editing !== "new" ? editing : undefined}
					first={list.length === 0}
					onDone={() => setEditing(null)}
				/>
			)}

			{setups.isPending && (
				<div className="bg-muted/60 h-48 animate-pulse rounded-2xl" />
			)}

			{ranked.length >= 2 && currency && (
				<section className={cn(card, "mb-6 p-5 sm:p-6")}>
					<h2 className="font-bold">Résultat par stratégie</h2>
					<p className="text-muted-foreground text-sm">
						Sur tous tes comptes, trades clôturés.
					</p>
					<div className="mt-2">
						<PnlBars rows={ranked} currency={currency} />
					</div>
				</section>
			)}

			{list.length > 0 && (
				<div className="grid items-start gap-4 lg:grid-cols-2">
					{list.map((s) => (
						<SetupCard
							key={s.id}
							setup={s}
							onEdit={() => {
								setEditing(s);
								window.scrollTo({ top: 0, behavior: "smooth" });
							}}
						/>
					))}
				</div>
			)}
		</div>
	);
}

function Stat({
	label,
	value,
	className,
}: {
	label: string;
	value: string;
	className?: string;
}) {
	return (
		<div>
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className={cn("mt-0.5 font-bold tabular-nums", className)}>
				{value}
			</dd>
		</div>
	);
}

/** Écart moyen par trade entre « tout respecté » et « règle sautée », dans une seule devise. */
function skipCost(stats: SetupRow["stats"]) {
	const a = stats.adherence;
	if (!a || a.followed.trades < 3 || a.skipped.trades < 3) return null;
	const currencies = new Set([
		...Object.keys(a.followed.pnl),
		...Object.keys(a.skipped.pnl),
	]);
	if (currencies.size !== 1) return null;
	const [currency] = [...currencies];
	if (!currency) return null;
	const avgFollowed = (a.followed.pnl[currency] ?? 0) / a.followed.trades;
	const avgSkipped = (a.skipped.pnl[currency] ?? 0) / a.skipped.trades;
	return { currency, diff: avgFollowed - avgSkipped };
}

function SetupCard({
	setup: s,
	onEdit,
}: {
	setup: SetupRow;
	onEdit: () => void;
}) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const setArchived = useMutation(trpc.setups.setArchived.mutationOptions());
	const remove = useMutation(trpc.setups.remove.mutationOptions());
	const st = s.stats;
	const total = st.trades + st.open;
	const cost = skipCost(st);

	const refresh = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: trpc.setups.pathKey() }),
			queryClient.invalidateQueries({ queryKey: trpc.trades.pathKey() }),
		]);

	return (
		<section
			className={cn(
				card,
				"flex flex-col p-5 sm:p-6",
				s.archived && "opacity-70",
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 className="truncate text-lg font-bold">{s.name}</h2>
					{s.description && (
						<p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm">
							{s.description}
						</p>
					)}
				</div>
				{s.archived && (
					<span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold">
						Archivée
					</span>
				)}
			</div>

			{st.trades === 0 ? (
				<p className="text-muted-foreground mt-4 text-sm">
					{st.open > 0
						? `${st.open} trade${st.open > 1 ? "s" : ""} en cours, aucun clôturé pour l'instant.`
						: "Aucun trade pour l'instant : choisis cette stratégie dans le formulaire de trade."}
				</p>
			) : (
				<dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
					<Stat label="Trades" value={String(st.trades)} />
					<Stat
						label="Réussite"
						value={st.winRate === null ? "—" : percent(st.winRate)}
					/>
					<Stat
						label="Résultat"
						value={amounts(st.pnl)}
						className={toneOf(st.pnl)}
					/>
					<Stat
						label="R moyen"
						value={st.avgR === null ? "—" : rMultiple(st.avgR)}
						className={st.avgR === null ? undefined : pnlTone(st.avgR)}
					/>
				</dl>
			)}

			{st.adherence && st.trades > 0 && (
				<div className="border-border mt-4 space-y-3 border-t pt-4">
					<ul className="space-y-2 text-sm">
						<AdherenceLine
							ok
							label="Toutes les règles respectées"
							bucket={st.adherence.followed}
						/>
						<AdherenceLine
							label="Au moins une règle sautée"
							bucket={st.adherence.skipped}
						/>
					</ul>
					{cost && cost.diff > 0 && (
						<p className="bg-loss-fill/10 text-loss rounded-lg px-3 py-2 text-sm font-semibold">
							Sauter une règle te coûte en moyenne{" "}
							{money(cost.diff, cost.currency, { decimals: 0 })} par trade.
						</p>
					)}
				</div>
			)}

			{s.rules.length > 0 && (
				<div className="border-border mt-4 border-t pt-4">
					<p className="text-muted-foreground mb-2 text-xs font-medium">
						Règles{st.trades > 0 && " · respectées sur les trades clôturés"}
					</p>
					<ul className="space-y-2">
						{st.rules.map((r) => (
							<li key={r.id} className="text-sm">
								<div className="flex items-baseline justify-between gap-3">
									<span className="min-w-0">{r.label}</span>
									{st.trades > 0 && (
										<span className="text-muted-foreground shrink-0 text-xs tabular-nums">
											{r.followed} / {st.trades}
										</span>
									)}
								</div>
								{r.skipped > 0 && Object.keys(r.skippedPnl).length > 0 && (
									<p className="text-muted-foreground text-xs">
										Sautée {r.skipped} fois :{" "}
										<span className={cn("font-semibold", toneOf(r.skippedPnl))}>
											{amounts(r.skippedPnl)}
										</span>
									</p>
								)}
							</li>
						))}
					</ul>
				</div>
			)}

			<div className="mt-auto flex flex-wrap gap-1 pt-4">
				{total > 0 && (
					<Link
						href={`/trades?strategie=${s.id}` as Route}
						className={cn(buttonGhost, "text-primary hover:text-primary h-8")}
					>
						Voir les trades
					</Link>
				)}
				<button
					type="button"
					className={cn(buttonGhost, "h-8")}
					onClick={onEdit}
				>
					Modifier
				</button>
				<button
					type="button"
					className={cn(buttonGhost, "h-8")}
					disabled={setArchived.isPending}
					onClick={() =>
						setArchived.mutate(
							{ id: s.id, archived: !s.archived },
							{
								onSuccess: () => {
									void refresh();
									toast.success(
										s.archived ? "Stratégie réactivée" : "Stratégie archivée",
										{
											description: s.archived
												? undefined
												: "Elle n'est plus proposée dans le formulaire de trade. Ses statistiques restent.",
										},
									);
								},
							},
						)
					}
				>
					{s.archived ? "Réactiver" : "Archiver"}
				</button>
				<button
					type="button"
					className={cn(buttonGhost, "hover:text-loss ml-auto h-8")}
					aria-label={`Supprimer la stratégie ${s.name}`}
					disabled={remove.isPending}
					onClick={() => {
						if (
							!window.confirm(
								total > 0
									? `Supprimer « ${s.name} » ? Ses ${total} trades restent dans ton journal, sans stratégie.`
									: `Supprimer « ${s.name} » ?`,
							)
						)
							return;
						remove.mutate(
							{ id: s.id },
							{
								onSuccess: () => {
									void refresh();
									toast.success("Stratégie supprimée");
								},
								onError: (e) => toast.error(e.message),
							},
						);
					}}
				>
					<Trash2 className="size-4" />
				</button>
			</div>
		</section>
	);
}

function AdherenceLine({
	ok,
	label,
	bucket,
}: {
	ok?: boolean;
	label: string;
	bucket: {
		trades: number;
		winRate: number | null;
		pnl: Record<string, number>;
	};
}) {
	const Icon = ok ? CircleCheck : CircleX;
	return (
		<li className="flex items-center gap-2">
			<Icon
				className={cn("size-4 shrink-0", ok ? "text-gain" : "text-loss")}
				aria-hidden
			/>
			<span className="min-w-0 flex-1">
				{label}
				<span className="text-muted-foreground block text-xs">
					{bucket.trades === 0
						? "aucun trade"
						: `${bucket.trades} trade${bucket.trades > 1 ? "s" : ""}${
								bucket.winRate === null
									? ""
									: ` · ${percent(bucket.winRate)} gagnants`
							}`}
				</span>
			</span>
			<span
				className={cn("shrink-0 font-bold tabular-nums", toneOf(bucket.pnl))}
			>
				{bucket.trades === 0 ? "—" : amounts(bucket.pnl)}
			</span>
		</li>
	);
}

/** `trap` : règle ajoutée d'après un piège déclaré à l'onboarding. */
type RuleDraft = { key: string; id?: string; label: string; trap?: string };

let draftKey = 0;
const newDraft = (label = ""): RuleDraft => ({
	key: `r${++draftKey}`,
	label,
});

const RULE_PLACEHOLDERS = [
	"Tendance de fond dans le sens du trade",
	"Entrée sur clôture de bougie, pas avant",
	"Gain visé au moins 2 fois le risque",
];

function SetupForm({
	setup,
	first,
	onDone,
}: {
	setup?: SetupRow;
	first: boolean;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const create = useMutation(trpc.setups.create.mutationOptions());
	const update = useMutation(trpc.setups.update.mutationOptions());
	const [name, setName] = useState(setup?.name ?? "");
	const [description, setDescription] = useState(setup?.description ?? "");
	const [rules, setRules] = useState<RuleDraft[]>(() =>
		setup?.rules.length
			? setup.rules.map((r) => ({ ...newDraft(r.label), id: r.id }))
			: [newDraft(), newDraft(), newDraft()],
	);
	const [error, setError] = useState<string | null>(null);
	const [templateKey, setTemplateKey] = useState<string | null>(null);
	const ruleRefs = useRef(new Map<string, HTMLTextAreaElement>());
	// Le profil de l'onboarding sert à suggérer des modèles, à la création seulement.
	const onboarding = useQuery({
		...trpc.onboarding.state.queryOptions(),
		enabled: !setup,
	});
	const p = onboarding.data?.profile;
	const profile: TemplateProfile | null = p
		? { markets: p.markets, style: p.style, struggles: p.struggles }
		: null;

	function pickTemplate(t: StrategyTemplate) {
		setName(t.name);
		setDescription(t.description);
		setRules([
			...t.rules.map((label) => newDraft(label)),
			...trapRules(profile).map((r) => ({
				...newDraft(r.rule),
				trap: r.struggle,
			})),
		]);
		setTemplateKey(t.key);
		setError(null);
	}

	function clearTemplate() {
		setName("");
		setDescription("");
		setRules([newDraft(), newDraft(), newDraft()]);
		setTemplateKey(null);
	}
	const pending = create.isPending || update.isPending;
	const tradeCount = setup ? setup.stats.trades + setup.stats.open : 0;

	function addRule(after?: string) {
		if (rules.length >= MAX_RULES) return;
		const draft = newDraft();
		setRules((list) => {
			const at = after
				? list.findIndex((r) => r.key === after) + 1
				: list.length;
			return [...list.slice(0, at), draft, ...list.slice(at)];
		});
		requestAnimationFrame(() => ruleRefs.current.get(draft.key)?.focus());
	}

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (!name.trim()) {
			setError("Donne un nom à ta stratégie.");
			return;
		}
		setError(null);
		const payload = {
			name: name.trim(),
			description: description.trim() || null,
			rules: rules
				.filter((r) => r.label.trim())
				.map((r) => ({ id: r.id, label: r.label.trim() })),
		};
		try {
			if (setup) await update.mutateAsync({ id: setup.id, ...payload });
			else await create.mutateAsync(payload);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: trpc.setups.pathKey() }),
				queryClient.invalidateQueries({ queryKey: trpc.trades.pathKey() }),
			]);
			toast.success(setup ? "Stratégie modifiée" : "Stratégie créée", {
				description: setup
					? undefined
					: "Choisis-la dans le formulaire de trade et coche ses règles.",
			});
			onDone();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Enregistrement impossible.",
			);
		}
	}

	return (
		<form
			noValidate
			onSubmit={(e) => void submit(e)}
			className={cn(card, "mb-6 space-y-5 p-5 sm:p-6")}
		>
			<div className="flex items-start gap-3">
				<span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
					<Crosshair className="size-5" aria-hidden />
				</span>
				<div>
					<h2 className="font-bold">
						{setup
							? "Modifier la stratégie"
							: first
								? "Ta première stratégie"
								: "Nouvelle stratégie"}
					</h2>
					<p className="text-muted-foreground text-sm">
						{first && !setup
							? "Un setup que tu trades souvent, et les conditions qui doivent être réunies pour le prendre."
							: "Les règles se cochent à chaque trade."}
					</p>
				</div>
			</div>

			{!setup && (
				<TemplatePicker
					profile={profile}
					selected={templateKey}
					onPick={pickTemplate}
					onClear={clearTemplate}
				/>
			)}

			<div className="grid gap-4">
				<Field
					label="Nom"
					htmlFor="s-name"
					error={error ?? undefined}
					className="sm:max-w-md"
				>
					<input
						id="s-name"
						className={input}
						maxLength={60}
						autoComplete="off"
						placeholder="Cassure du range de l'ouverture…"
						value={name}
						aria-invalid={!!error}
						onChange={(e) => setName(e.target.value)}
					/>
				</Field>
				<Field label="Description" htmlFor="s-description" optional>
					{/* Texte sur plusieurs lignes : la description d'un modèle doit se lire en entier. */}
					<textarea
						id="s-description"
						rows={2}
						className={cn(
							input,
							"field-sizing-content h-auto min-h-16 resize-none py-2.5",
						)}
						maxLength={1000}
						placeholder="Marché, horaires, idée du setup…"
						value={description}
						onChange={(e) => setDescription(e.target.value)}
					/>
				</Field>
			</div>

			<div>
				<p className="text-sm font-medium" id="s-rules">
					Règles à respecter
				</p>
				<p className="text-muted-foreground mb-2 text-xs">
					Une condition par ligne. Entrée pour passer à la suivante.
				</p>
				<ul className="space-y-2" aria-labelledby="s-rules">
					{rules.map((r, i) => (
						<li key={r.key}>
							<div className="flex items-center gap-2">
								<span className="text-muted-foreground w-5 shrink-0 text-right text-xs tabular-nums">
									{i + 1}.
								</span>
								{/* Une ligne qui s'agrandit : la règle se lit en entier, même sur mobile. */}
								<textarea
									ref={(el) => {
										if (el) ruleRefs.current.set(r.key, el);
										else ruleRefs.current.delete(r.key);
									}}
									rows={1}
									aria-label={`Règle ${i + 1}`}
									className={cn(
										input,
										"field-sizing-content h-auto min-h-10 min-w-0 resize-none py-2",
									)}
									maxLength={120}
									autoComplete="off"
									placeholder={RULE_PLACEHOLDERS[i] ?? ""}
									value={r.label}
									onChange={(e) => {
										const label = e.target.value.replace(/\s*\n\s*/g, " ");
										setRules((list) =>
											list.map((x) => (x.key === r.key ? { ...x, label } : x)),
										);
									}}
									onKeyDown={(e) => {
										if (e.key === "Enter") {
											e.preventDefault();
											addRule(r.key);
										}
									}}
								/>
								<button
									type="button"
									className={cn(buttonGhost, "size-9 px-0")}
									aria-label={`Retirer la règle ${i + 1}`}
									onClick={() =>
										setRules((list) => list.filter((x) => x.key !== r.key))
									}
								>
									<X className="size-4" />
								</button>
							</div>
							{r.trap && STRUGGLE_SHORT[r.trap] && (
								<p className="text-muted-foreground mt-1 pl-7 text-xs">
									Ajoutée d'après ton diagnostic : tu nous as dit que{" "}
									{STRUGGLE_SHORT[r.trap]} te coûte.
								</p>
							)}
						</li>
					))}
				</ul>
				{rules.length < MAX_RULES && (
					<button
						type="button"
						className={cn(buttonGhost, "text-primary hover:text-primary mt-2")}
						onClick={() => addRule()}
					>
						<Plus className="size-4" />
						Ajouter une règle
					</button>
				)}
				{setup && tradeCount > 0 && (
					<p className="text-muted-foreground mt-2 text-xs">
						Ajouter ou retirer une règle recalcule le score de ses {tradeCount}{" "}
						trade{tradeCount > 1 ? "s" : ""}.
					</p>
				)}
			</div>

			<div className="flex flex-wrap gap-2">
				<button type="submit" className={buttonPrimary} disabled={pending}>
					{setup ? "Enregistrer" : "Créer la stratégie"}
				</button>
				{(!first || setup) && (
					<button type="button" className={buttonSecondary} onClick={onDone}>
						Annuler
					</button>
				)}
			</div>
		</form>
	);
}

/**
 * Modèles de stratégies : ceux qui correspondent au profil d'abord. Quand il y
 * en a, seuls eux s'affichent, avec une case pour voir tous les modèles.
 */
function TemplatePicker({
	profile,
	selected,
	onPick,
	onClear,
}: {
	profile: TemplateProfile | null;
	selected: string | null;
	onPick: (t: StrategyTemplate) => void;
	onClear: () => void;
}) {
	const [showAll, setShowAll] = useState(false);
	const items = orderedTemplates(profile);
	const hasSuggested = items.some((i) => i.suggested);
	const visible =
		showAll || !hasSuggested ? items : items.filter((i) => i.suggested);

	return (
		<div>
			<div className="flex flex-wrap items-center justify-between gap-x-3">
				<p className="text-sm font-medium" id="s-templates">
					Partir d'un modèle
				</p>
				{selected && (
					<button
						type="button"
						className={cn(buttonGhost, "h-8 px-2 text-xs")}
						onClick={onClear}
					>
						Partir de zéro
					</button>
				)}
			</div>
			<p className="text-muted-foreground mb-2 text-xs">
				Choisis un setup connu, puis adapte le nom et les règles à ta façon de
				trader.
			</p>
			<fieldset
				aria-labelledby="s-templates"
				className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-4"
			>
				{visible.map(({ template: t, suggested }) => {
					const active = selected === t.key;
					return (
						<button
							key={t.key}
							type="button"
							aria-pressed={active}
							onClick={() => onPick(t)}
							className={cn(
								"border-input hover:border-primary/60 hover:bg-muted/40 rounded-lg border p-3 text-left transition-colors",
								active && "border-primary bg-primary/10 hover:bg-primary/10",
							)}
						>
							{suggested && (
								<span className="text-primary mb-1 block text-[11px] font-semibold tracking-wide uppercase">
									Suggéré pour toi
								</span>
							)}
							<span className="block text-sm leading-snug font-semibold">
								{t.name}
							</span>
							<span className="text-muted-foreground mt-1 block text-xs leading-snug">
								{templateTags(t)}
							</span>
						</button>
					);
				})}
				{!showAll && hasSuggested && (
					<button
						type="button"
						onClick={() => setShowAll(true)}
						className="border-input text-muted-foreground hover:text-foreground hover:border-primary/60 flex items-center justify-center gap-2 rounded-lg border border-dashed p-3 text-sm font-medium transition-colors"
					>
						<LayoutGrid className="size-4" aria-hidden />
						Voir les {items.length} modèles
					</button>
				)}
			</fieldset>
			<p className="text-muted-foreground mt-2 text-xs">
				Des exemples à adapter, pas un conseil en investissement.
			</p>
		</div>
	);
}
