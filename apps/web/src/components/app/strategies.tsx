"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, Crosshair, Plus, Trash2, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { money, percent, pnlTone, rMultiple } from "@/lib/format";
import type { SetupRow } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { type PnlBarRow, PnlBars } from "./emotions";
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

type RuleDraft = { key: string; id?: string; label: string };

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
	const ruleRefs = useRef(new Map<string, HTMLInputElement>());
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

			<div className="grid gap-4 sm:grid-cols-2">
				<Field label="Nom" htmlFor="s-name" error={error ?? undefined}>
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
					<input
						id="s-description"
						className={input}
						maxLength={1000}
						autoComplete="off"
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
						<li key={r.key} className="flex items-center gap-2">
							<span className="text-muted-foreground w-5 shrink-0 text-right text-xs tabular-nums">
								{i + 1}.
							</span>
							<input
								ref={(el) => {
									if (el) ruleRefs.current.set(r.key, el);
									else ruleRefs.current.delete(r.key);
								}}
								aria-label={`Règle ${i + 1}`}
								className={cn(input, "min-w-0")}
								maxLength={120}
								autoComplete="off"
								placeholder={RULE_PLACEHOLDERS[i] ?? ""}
								value={r.label}
								onChange={(e) =>
									setRules((list) =>
										list.map((x) =>
											x.key === r.key ? { ...x, label: e.target.value } : x,
										),
									)
								}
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
