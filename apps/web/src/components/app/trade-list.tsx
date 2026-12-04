"use client";

import {
	EMOTION_BEFORE_INFO,
	EMOTIONS_BEFORE,
} from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
	Camera,
	ChevronLeft,
	ChevronRight,
	Download,
	ListChecks,
	NotebookPen,
	Plus,
	Upload,
	X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadTradesCsv } from "@/lib/export";
import {
	dayLabel,
	money,
	number,
	percent,
	pnlTone,
	rMultiple,
	timeLabel,
} from "@/lib/format";
import { browserTimezone, type TradeRow } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { ScoreBadge } from "./checkin";
import { DownloadButton } from "./data-export";
import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	input,
	PageHeader,
	SideBadge,
	select,
} from "./ui";

const RESULTS = [
	{ value: "", label: "Tous les résultats" },
	{ value: "win", label: "Gagnants" },
	{ value: "loss", label: "Perdants" },
	{ value: "breakeven", label: "À zéro" },
	{ value: "open", label: "En cours" },
] as const;
type Result = Exclude<(typeof RESULTS)[number]["value"], "">;

const SIDE_FILTERS = [
	{ value: "", label: "Long et short" },
	{ value: "long", label: "Long" },
	{ value: "short", label: "Short" },
] as const;

const EMOTION_FILTERS = [
	{ value: "", label: "Toutes les émotions" },
	...EMOTIONS_BEFORE.map((e) => ({
		value: e,
		label: EMOTION_BEFORE_INFO[e].label,
	})),
	{ value: "none", label: "Sans check-in" },
];
type EmotionFilter = (typeof EMOTIONS_BEFORE)[number] | "none";

const SCORE_FILTERS = [
	{ value: "", label: "Tous les scores" },
	{ value: "low", label: "Score sous 50" },
	{ value: "mid", label: "Score de 50 à 74" },
	{ value: "high", label: "Score de 75 et plus" },
	{ value: "none", label: "Sans score" },
] as const;
type ScoreFilter = Exclude<(typeof SCORE_FILTERS)[number]["value"], "">;

const isDay = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function TradeList() {
	const trpc = useTRPC();
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const [tz] = useState(browserTimezone);

	// Les filtres vivent dans l'URL : partageables, et le calendrier peut y renvoyer.
	const filters = {
		compte: params.get("compte") ?? "",
		resultat: params.get("resultat") ?? "",
		sens: params.get("sens") ?? "",
		emotion: params.get("emotion") ?? "",
		score: params.get("score") ?? "",
		erreur: params.get("erreur") ?? "",
		strategie: params.get("strategie") ?? "",
		symbole: params.get("symbole") ?? "",
		du: params.get("du") ?? "",
		au: params.get("au") ?? "",
		page: Math.max(1, Number(params.get("page")) || 1),
	};

	function setFilter(key: string, value: string) {
		const next = new URLSearchParams(params.toString());
		if (value) next.set(key, value);
		else next.delete(key);
		if (key !== "page") next.delete("page");
		const qs = next.toString();
		router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, {
			scroll: false,
		});
	}

	// Recherche de symbole : on attend une courte pause avant de filtrer.
	const [symbol, setSymbol] = useState(filters.symbole);
	const pushedSymbol = useRef(filters.symbole);
	useEffect(() => {
		// Changement venu d'ailleurs (« Effacer les filtres »…) : on resynchronise le champ.
		if (filters.symbole !== pushedSymbol.current) {
			pushedSymbol.current = filters.symbole;
			setSymbol(filters.symbole);
		}
	}, [filters.symbole]);
	useEffect(() => {
		const value = symbol.trim();
		if (value === pushedSymbol.current) return;
		const t = setTimeout(() => {
			pushedSymbol.current = value;
			setFilter("symbole", value);
		}, 300);
		return () => clearTimeout(t);
	});

	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const resultFilter = RESULTS.some((r) => r.value === filters.resultat)
		? (filters.resultat as Result | "")
		: "";
	const sideFilter =
		filters.sens === "long" || filters.sens === "short" ? filters.sens : "";
	const emotionFilter = EMOTION_FILTERS.some(
		(e) => e.value && e.value === filters.emotion,
	)
		? (filters.emotion as EmotionFilter)
		: "";
	const scoreFilter = SCORE_FILTERS.some(
		(f) => f.value && f.value === filters.score,
	)
		? (filters.score as ScoreFilter)
		: "";
	const accountFilter = accounts.data?.some((a) => a.id === filters.compte)
		? filters.compte
		: "";
	// Filtre par erreur : seulement celles que le trader a déjà notées.
	const mistakes = useQuery({
		...trpc.trades.mistakes.queryOptions(),
		select: (list) => list.filter((m) => m.uses > 0),
	});
	const mistakeFilter = filters.erreur.slice(0, 40);
	const setups = useQuery(trpc.setups.options.queryOptions());
	const setupFilter = setups.data?.some((s) => s.id === filters.strategie)
		? filters.strategie
		: "";

	const trades = useQuery({
		...trpc.trades.list.queryOptions({
			tz,
			accountId: accountFilter || undefined,
			result: resultFilter || undefined,
			side: sideFilter || undefined,
			emotion: emotionFilter || undefined,
			score: scoreFilter || undefined,
			mistake: mistakeFilter || undefined,
			setupId: setupFilter || undefined,
			symbol: filters.symbole || undefined,
			from: isDay(filters.du) ? filters.du : undefined,
			to: isDay(filters.au) ? filters.au : undefined,
			page: filters.page,
		}),
		placeholderData: keepPreviousData,
		enabled: accounts.isSuccess,
	});

	const hasFilters = !!(
		filters.compte ||
		filters.resultat ||
		filters.sens ||
		filters.emotion ||
		filters.score ||
		filters.erreur ||
		filters.strategie ||
		filters.symbole ||
		filters.du ||
		filters.au
	);
	const data = trades.data;
	const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
	const multiAccount = (accounts.data?.length ?? 0) > 1;

	const periodLabel = useMemo(() => {
		if (!isDay(filters.du) && !isDay(filters.au)) return null;
		if (filters.du && filters.du === filters.au)
			return `du ${dayLabel(filters.du)}`;
		return [
			isDay(filters.du) ? `du ${dayLabel(filters.du)}` : "",
			isDay(filters.au) ? `au ${dayLabel(filters.au)}` : "",
		]
			.filter(Boolean)
			.join(" ");
	}, [filters.du, filters.au]);

	if (accounts.isSuccess && accounts.data.length === 0) {
		return (
			<div>
				<PageHeader title="Trades" />
				<EmptyState
					icon={<ListChecks className="size-6" />}
					title="Commence par créer un compte"
					description="Tes trades seront rangés par compte&nbsp;: perso, challenge ou compte financé."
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
		<div>
			<PageHeader
				title="Trades"
				description={
					periodLabel
						? `Trades ${periodLabel}`
						: "Tout ton historique, filtrable."
				}
				actions={
					<>
						<DownloadButton
							title={
								hasFilters
									? "Exporter les trades filtrés en CSV"
									: "Exporter tous les trades en CSV"
							}
							onDownload={() =>
								downloadTradesCsv({
									accountId: accountFilter || undefined,
									result: resultFilter || undefined,
									side: sideFilter || undefined,
									emotion: emotionFilter || undefined,
									score: scoreFilter || undefined,
									mistake: mistakeFilter || undefined,
									setupId: setupFilter || undefined,
									symbol: filters.symbole || undefined,
									from: isDay(filters.du) ? filters.du : undefined,
									to: isDay(filters.au) ? filters.au : undefined,
								})
							}
							className={buttonSecondary}
						>
							<Download className="size-4" />
							Exporter
						</DownloadButton>
						<Link href="/import" className={buttonSecondary}>
							<Upload className="size-4" />
							Importer
						</Link>
						<Link href="/trades/nouveau" className={buttonPrimary}>
							<Plus className="size-4" />
							Nouveau trade
						</Link>
					</>
				}
			/>

			{/* Filtres : une seule rangée au-dessus de la liste */}
			<div className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-4">
				<select
					aria-label="Compte"
					className={select}
					value={accountFilter}
					onChange={(e) => setFilter("compte", e.target.value)}
				>
					<option value="">Tous les comptes</option>
					{accounts.data?.map((a) => (
						<option key={a.id} value={a.id}>
							{a.name}
						</option>
					))}
				</select>
				<select
					aria-label="Résultat"
					className={select}
					value={resultFilter}
					onChange={(e) => setFilter("resultat", e.target.value)}
				>
					{RESULTS.map((r) => (
						<option key={r.value} value={r.value}>
							{r.label}
						</option>
					))}
				</select>
				<select
					aria-label="Sens"
					className={select}
					value={sideFilter}
					onChange={(e) => setFilter("sens", e.target.value)}
				>
					{SIDE_FILTERS.map((s) => (
						<option key={s.value} value={s.value}>
							{s.label}
						</option>
					))}
				</select>
				<select
					aria-label="Émotion"
					className={select}
					value={emotionFilter}
					onChange={(e) => setFilter("emotion", e.target.value)}
				>
					{EMOTION_FILTERS.map((e) => (
						<option key={e.value} value={e.value}>
							{e.label}
						</option>
					))}
				</select>
				<select
					aria-label="Score"
					className={select}
					value={scoreFilter}
					onChange={(e) => setFilter("score", e.target.value)}
				>
					{SCORE_FILTERS.map((f) => (
						<option key={f.value} value={f.value}>
							{f.label}
						</option>
					))}
				</select>
				{!!setups.data?.length && (
					<select
						aria-label="Stratégie"
						className={select}
						value={setupFilter}
						onChange={(e) => setFilter("strategie", e.target.value)}
					>
						<option value="">Toutes les stratégies</option>
						{setups.data.map((s) => (
							<option key={s.id} value={s.id}>
								{s.name}
								{s.archived ? " (archivée)" : ""}
							</option>
						))}
					</select>
				)}
				{(!!mistakes.data?.length || !!mistakeFilter) && (
					<select
						aria-label="Erreur"
						className={select}
						value={mistakeFilter}
						onChange={(e) => setFilter("erreur", e.target.value)}
					>
						<option value="">Toutes les erreurs</option>
						{mistakeFilter &&
							!mistakes.data?.some((m) => m.name === mistakeFilter) && (
								<option value={mistakeFilter}>{mistakeFilter}</option>
							)}
						{mistakes.data?.map((m) => (
							<option key={m.name} value={m.name}>
								{m.name} ({m.uses})
							</option>
						))}
					</select>
				)}
				<input
					aria-label="Symbole"
					type="search"
					className={input}
					placeholder="Symbole…"
					value={symbol}
					onChange={(e) => setSymbol(e.target.value)}
				/>
				<input
					aria-label="Du"
					type="date"
					className={cn(input, "min-w-0")}
					value={isDay(filters.du) ? filters.du : ""}
					max={isDay(filters.au) ? filters.au : undefined}
					onChange={(e) => setFilter("du", e.target.value)}
				/>
				<input
					aria-label="Au"
					type="date"
					className={cn(input, "min-w-0")}
					value={isDay(filters.au) ? filters.au : ""}
					min={isDay(filters.du) ? filters.du : undefined}
					onChange={(e) => setFilter("au", e.target.value)}
				/>
			</div>

			{/* Résumé des trades filtrés, par devise */}
			<div className="mb-4 flex min-h-9 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
				{data?.summary.map((s) => (
					<p key={s.currency} className="text-muted-foreground">
						<span className="text-foreground font-semibold">
							{number(s.count)} trade{s.count > 1 ? "s" : ""}
						</span>
						{data.summary.length > 1 && ` en ${s.currency}`} · Résultat net{" "}
						<span className={cn("font-semibold", pnlTone(s.netPnl))}>
							{money(s.netPnl, s.currency, { signed: true })}
						</span>
						{s.closed > 0 && <> · {percent(s.wins / s.closed)} de réussite</>}
					</p>
				))}
				{hasFilters && (
					<button
						type="button"
						className={cn(buttonGhost, "h-8 px-2.5")}
						onClick={() => router.replace(pathname as Route, { scroll: false })}
					>
						<X className="size-4" />
						Effacer les filtres
					</button>
				)}
			</div>

			{trades.isPending && (
				<div className="bg-muted/60 h-80 animate-pulse rounded-2xl" />
			)}

			{data && data.items.length === 0 && (
				<EmptyState
					icon={<ListChecks className="size-6" />}
					title={
						hasFilters
							? "Aucun trade pour ces filtres"
							: "Aucun trade pour l'instant"
					}
					description={
						hasFilters
							? "Élargis ta recherche ou efface les filtres."
							: "Saisis ton premier trade\u00a0: ça prend 20 secondes."
					}
					action={
						hasFilters ? (
							<button
								type="button"
								className={buttonSecondary}
								onClick={() => router.replace(pathname as Route)}
							>
								Effacer les filtres
							</button>
						) : (
							<div className="flex flex-wrap justify-center gap-2">
								<Link href="/trades/nouveau" className={buttonPrimary}>
									<Plus className="size-4" />
									Ajouter un trade
								</Link>
								<Link href="/import" className={buttonSecondary}>
									<Upload className="size-4" />
									Importer un fichier
								</Link>
							</div>
						)
					}
				/>
			)}

			{data && data.items.length > 0 && (
				<div
					className={cn(
						card,
						"overflow-hidden transition-opacity",
						trades.isPlaceholderData && "opacity-60",
					)}
				>
					{/* Écran large : tableau */}
					<table className="hidden w-full text-sm md:table">
						<thead>
							<tr className="border-border text-muted-foreground border-b text-left text-xs">
								<th className="px-4 py-3 font-medium">Date</th>
								<th className="px-4 py-3 font-medium">Symbole</th>
								{multiAccount && (
									<th className="px-4 py-3 font-medium">Compte</th>
								)}
								<th className="px-4 py-3 font-medium">Émotion</th>
								<th className="hidden px-4 py-3 text-right font-medium lg:table-cell">
									Entrée → sortie
								</th>
								<th className="px-4 py-3 text-right font-medium">R</th>
								<th className="px-4 py-3 text-right font-medium">Score</th>
								<th className="px-4 py-3 text-right font-medium">
									Résultat net
								</th>
							</tr>
						</thead>
						<tbody className="tabular-nums">
							{data.items.map((t) => (
								<tr
									key={t.id}
									className="border-border hover:bg-muted/50 cursor-pointer border-b last:border-0"
									onClick={() => router.push(`/trades/${t.id}`)}
								>
									<td className="px-4 py-3 whitespace-nowrap">
										<span className="font-medium">{dayLabel(t.day)}</span>
										<span className="text-muted-foreground ml-2 text-xs">
											{timeLabel(t.closedAt ?? t.openedAt)}
										</span>
									</td>
									<td className="px-4 py-3">
										<div className="flex items-center gap-2">
											<Link
												href={`/trades/${t.id}`}
												className="font-semibold hover:underline"
												onClick={(e) => e.stopPropagation()}
											>
												{t.symbol}
											</Link>
											<SideBadge side={t.side} />
											{t.hasNotes && (
												<NotebookPen
													className="text-muted-foreground size-3.5"
													aria-label="Avec notes"
												/>
											)}
											{t.captures > 0 && (
												<Camera
													className="text-muted-foreground size-3.5"
													aria-label={
														t.captures > 1
															? `${t.captures} captures d'écran`
															: "Une capture d'écran"
													}
												/>
											)}
											<MistakesBadge mistakes={t.mistakes} />
											{t.setupName && (
												<span className="text-muted-foreground max-w-32 truncate text-xs">
													{t.setupName}
												</span>
											)}
										</div>
									</td>
									{multiAccount && (
										<td className="text-muted-foreground max-w-40 truncate px-4 py-3">
											{t.accountName}
										</td>
									)}
									<td className="px-4 py-3 whitespace-nowrap">
										{t.emotionBefore ? (
											EMOTION_BEFORE_INFO[t.emotionBefore].label
										) : (
											<span className="text-muted-foreground">—</span>
										)}
									</td>
									<td className="text-muted-foreground hidden px-4 py-3 text-right whitespace-nowrap lg:table-cell">
										<Prices trade={t} />
									</td>
									<td className="px-4 py-3 text-right whitespace-nowrap">
										{t.rMultiple === null ? (
											<span className="text-muted-foreground">—</span>
										) : (
											rMultiple(t.rMultiple)
										)}
									</td>
									<td className="px-4 py-3 text-right">
										<ScoreBadge score={t.score} />
									</td>
									<td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
										<Pnl trade={t} />
									</td>
								</tr>
							))}
						</tbody>
					</table>

					{/* Mobile : liste */}
					<ul className="divide-border divide-y md:hidden">
						{data.items.map((t) => (
							<li key={t.id}>
								<Link
									href={`/trades/${t.id}`}
									className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3"
								>
									<div className="min-w-0 flex-1">
										<div className="flex items-center gap-2">
											<span className="font-semibold">{t.symbol}</span>
											<SideBadge side={t.side} />
											{t.score !== null && <ScoreBadge score={t.score} />}
											<MistakesBadge mistakes={t.mistakes} />
										</div>
										<p className="text-muted-foreground truncate text-xs">
											{dayLabel(t.day)} · {timeLabel(t.closedAt ?? t.openedAt)}
											{t.emotionBefore &&
												` · ${EMOTION_BEFORE_INFO[t.emotionBefore].label}`}
											{multiAccount && ` · ${t.accountName}`}
											{t.setupName && ` · ${t.setupName}`}
										</p>
									</div>
									<div className="text-right text-sm font-semibold tabular-nums">
										<Pnl trade={t} />
										{t.rMultiple !== null && (
											<p className="text-muted-foreground text-xs font-normal">
												{rMultiple(t.rMultiple)}
											</p>
										)}
									</div>
								</Link>
							</li>
						))}
					</ul>
				</div>
			)}

			{data && pages > 1 && (
				<div className="mt-4 flex items-center justify-between gap-3 text-sm">
					<p className="text-muted-foreground">
						Page {filters.page} sur {pages}
					</p>
					<div className="flex gap-2">
						<button
							type="button"
							className={buttonSecondary}
							disabled={filters.page <= 1}
							onClick={() => setFilter("page", String(filters.page - 1))}
						>
							<ChevronLeft className="size-4" />
							Précédente
						</button>
						<button
							type="button"
							className={buttonSecondary}
							disabled={filters.page >= pages}
							onClick={() => setFilter("page", String(filters.page + 1))}
						>
							Suivante
							<ChevronRight className="size-4" />
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

function Prices({ trade: t }: { trade: TradeRow }) {
	if (t.entryPrice === null) return <span>—</span>;
	return (
		<>
			{number(t.entryPrice, 5)}
			{t.exitPrice !== null && <> → {number(t.exitPrice, 5)}</>}
		</>
	);
}

function Pnl({ trade: t }: { trade: TradeRow }) {
	if (t.status === "open" || t.pnl === null) {
		return (
			<span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs font-semibold">
				En cours
			</span>
		);
	}
	return (
		<span className={pnlTone(t.pnl)}>
			{money(t.pnl, t.currency, { signed: true })}
		</span>
	);
}

/** Erreurs notées sur le trade : la première, puis « +2 » pour les autres. */
function MistakesBadge({ mistakes }: { mistakes: string[] }) {
	const [first, ...rest] = mistakes;
	if (!first) return null;
	return (
		<span
			className="bg-loss-fill/10 text-loss max-w-36 truncate rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
			title={`Erreurs : ${mistakes.join(", ")}`}
		>
			{first}
			{rest.length > 0 && ` +${rest.length}`}
		</span>
	);
}
