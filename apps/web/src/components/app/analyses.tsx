"use client";

import {
	applyWhatIf,
	type Scenario,
	type ScenarioGroup,
	type WhatIf,
} from "@journal-trading/api/insights";
import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
	ArrowRight,
	Check,
	CircleAlert,
	Lightbulb,
	Table2,
	TrendingUp,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { dayLabel, money, pnlTone } from "@/lib/format";
import type { InsightsData, Period, Scope } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { niceTicks, useWidth } from "./dashboard/equity-chart";
import { ProBadge, ProLock } from "./pro-lock";
import { ScopeFilters, useScopeAndPeriod } from "./scope-filters";
import {
	buttonGhost,
	buttonPrimary,
	card,
	EmptyState,
	PageHeader,
	Segmented,
} from "./ui";

type Insights = InsightsData;

const tradesHref = (filter: Record<string, string>) =>
	`/trades?${new URLSearchParams(filter).toString()}` as Route;

export function Analyses() {
	const trpc = useTRPC();
	const filters = useScopeAndPeriod();
	const { accounts, tz, selected, period } = filters;
	const insights = useQuery({
		...trpc.stats.insights.queryOptions({
			scope: selected?.scope ?? { currency: "USD" },
			tz,
			period,
		}),
		enabled: !!selected,
		placeholderData: keepPreviousData,
	});

	const header = (
		<PageHeader
			title="Analyses"
			description="Ce que tes trades disent de ta façon de trader, et ce que tu aurais gagné en évitant tes pièges."
		/>
	);

	if (accounts.isPending || (selected && !insights.data)) {
		return (
			<div>
				{header}
				<div className="bg-muted/60 h-72 animate-pulse rounded-2xl" />
			</div>
		);
	}
	if (!selected) {
		return (
			<div>
				{header}
				<EmptyState
					icon={<Lightbulb className="size-6" />}
					title="Commence par créer un compte"
					action={
						<Link href="/comptes?nouveau=1" className={buttonPrimary}>
							Créer un compte
						</Link>
					}
				/>
			</div>
		);
	}

	const d = insights.data;
	if (!d) return null;

	return (
		<div>
			{header}
			<ScopeFilters state={filters} />
			{d.closedTrades === 0 ? (
				<EmptyState
					icon={<Lightbulb className="size-6" />}
					title="Aucun trade clôturé sur cette période"
					description="Change de période, ou ajoute tes trades."
				/>
			) : (
				<div
					className={cn(
						"space-y-4 transition-opacity",
						insights.isPlaceholderData && "opacity-60",
					)}
				>
					{d.locked ? (
						<AnalysesLocked data={d} />
					) : (
						<>
							<PatternsSection data={d} />
							{d.whatIf && (
								<WhatIfSection
									key={`${selected.key}|${period}`}
									whatIf={d.whatIf}
									currency={d.currency}
								/>
							)}
						</>
					)}
				</div>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------
// Schémas

function PatternRow({
	pattern: p,
	compact,
}: {
	pattern: Insights["patterns"][number];
	compact?: boolean;
}) {
	const Icon = p.tone === "bad" ? CircleAlert : TrendingUp;
	return (
		<li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
			<span
				className={cn(
					"mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
					p.tone === "bad"
						? "bg-loss-fill/10 text-loss"
						: "bg-gain-fill/10 text-gain",
				)}
				aria-hidden
			>
				<Icon className="size-4" />
			</span>
			<div className="min-w-0 flex-1">
				<p className="font-semibold">{p.title}</p>
				<p className="text-muted-foreground text-sm">{p.detail}</p>
				{p.filter && !compact && (
					<Link
						href={tradesHref(p.filter)}
						className="text-primary mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
					>
						Voir ces trades
						<ArrowRight className="size-3" />
					</Link>
				)}
			</div>
		</li>
	);
}

/** Au-delà, la liste devient difficile à lire : le reste se déplie. */
const PATTERNS_SHOWN = 5;

/**
 * Offre Essentiel : le serveur ne renvoie que des montants. On montre ce que
 * coûte le pire schéma et ce qu'aurait rapporté d'éviter le piège n°1.
 */
function AnalysesLocked({ data: d }: { data: Insights }) {
	const l = d.locked;
	if (!l) return null;
	const found = d.enough && (l.topCost !== null || l.topGain !== null);
	return (
		<ProLock
			title={
				found
					? "Tes trades montrent déjà ce qui te coûte"
					: "Découvre ce qui te coûte, trade par trade"
			}
			description="Pro te montre quels comportements te coûtent de l'argent (le jour, l'heure, l'émotion, la série de pertes) et ce que tu aurais gagné en les évitant."
			highlight={
				!d.enough ? (
					<p className="bg-muted/50 max-w-2xl rounded-lg px-4 py-3 text-sm">
						Encore <strong>{d.needed}</strong> trade{d.needed > 1 ? "s" : ""}{" "}
						clôturé{d.needed > 1 ? "s" : ""} sur cette période, et les analyses
						pourront chercher tes schémas.
					</p>
				) : found ? (
					<div className="grid max-w-2xl gap-3 sm:grid-cols-2">
						{l.topCost !== null && (
							<div className="bg-loss-fill/10 border-loss/25 rounded-lg border p-4">
								<p className="text-muted-foreground text-sm">
									Ton schéma le plus coûteux
								</p>
								<p className="text-loss mt-1 font-mono text-2xl font-semibold">
									{money(-l.topCost, d.currency)}
								</p>
								<p className="text-muted-foreground mt-1 text-xs">
									{l.patterns} schéma{l.patterns > 1 ? "s" : ""} repéré
									{l.patterns > 1 ? "s" : ""} sur cette période
								</p>
							</div>
						)}
						{l.topGain !== null && (
							<div className="bg-gain-fill/10 border-gain/25 rounded-lg border p-4">
								<p className="text-muted-foreground text-sm">
									En évitant ton piège n°1
								</p>
								<p className="text-gain mt-1 font-mono text-2xl font-semibold">
									{money(l.topGain, d.currency, { signed: true })}
								</p>
								<p className="text-muted-foreground mt-1 text-xs">
									de plus sur cette période
								</p>
							</div>
						)}
					</div>
				) : null
			}
			points={[
				"Les schémas qui te coûtent, repérés automatiquement",
				"Les trades concernés, en un clic",
				"« Et si… » : ta courbe sans tes pièges",
				"Le piège qui t'a coûté le plus, coché d'office",
			]}
		/>
	);
}

function PatternsSection({ data: d }: { data: Insights }) {
	const [showAll, setShowAll] = useState(false);
	const hidden = showAll ? 0 : Math.max(0, d.patterns.length - PATTERNS_SHOWN);
	const shown = hidden ? d.patterns.slice(0, PATTERNS_SHOWN) : d.patterns;
	return (
		<section className={cn(card, "p-5 sm:p-6")}>
			<h2 className="font-bold">Ce que tes trades disent</h2>
			<p className="text-muted-foreground text-sm">
				Des observations sur ton historique, pas des prédictions. Un schéma
				n'apparaît que s'il repose sur assez de trades.
			</p>
			<div className="mt-4">
				{!d.enough ? (
					<p className="bg-muted/50 rounded-lg px-4 py-3 text-sm">
						Encore <strong>{d.needed}</strong> trade{d.needed > 1 ? "s" : ""}{" "}
						clôturé{d.needed > 1 ? "s" : ""} sur cette période pour chercher tes
						schémas. En dessous, on risquerait de te raconter n'importe quoi.
					</p>
				) : d.patterns.length === 0 ? (
					<p className="bg-muted/50 rounded-lg px-4 py-3 text-sm">
						Rien ne ressort nettement sur cette période : pas de piège qui
						revient assez souvent pour être sûr.
					</p>
				) : (
					<>
						<ul className="divide-border divide-y">
							{shown.map((p) => (
								<PatternRow key={p.id} pattern={p} />
							))}
						</ul>
						{hidden > 0 && (
							<button
								type="button"
								onClick={() => setShowAll(true)}
								className={cn(
									buttonGhost,
									"text-primary hover:text-primary mt-2 h-8",
								)}
							>
								Voir {hidden === 1 ? "l'autre schéma" : `les ${hidden} autres`}
							</button>
						)}
					</>
				)}
			</div>
		</section>
	);
}

/** Aperçu du tableau de bord : les deux schémas les plus coûteux. */
export function InsightsPreview({
	scope,
	period,
	tz,
}: {
	scope: Scope;
	period: Period;
	tz: string;
}) {
	const trpc = useTRPC();
	const insights = useQuery(
		trpc.stats.insights.queryOptions({ scope, tz, period, summary: true }),
	);
	const patterns = insights.data?.patterns ?? [];
	const locked = insights.data?.locked;
	if (locked) {
		// Offre Essentiel : le montant, et le lien vers les analyses (Pro).
		if (!insights.data?.enough || locked.topCost === null) return null;
		return (
			<section className={cn(card, "p-4 sm:p-5")}>
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0">
						<h2 className="flex items-center gap-2 font-semibold">
							Ce que tes trades disent
							<ProBadge />
						</h2>
						<p className="text-muted-foreground mt-1 text-sm">
							{locked.patterns} schéma{locked.patterns > 1 ? "s" : ""} te coûte
							{locked.patterns > 1 ? "nt" : ""} de l'argent sur cette période.
							Le plus coûteux :{" "}
							<span className="text-loss font-mono font-semibold">
								{money(-locked.topCost, insights.data.currency)}
							</span>
							.
						</p>
					</div>
					<Link
						href="/analyses"
						className={cn(buttonGhost, "text-primary hover:text-primary h-8")}
					>
						Voir lesquels
						<ArrowRight className="size-4" />
					</Link>
				</div>
			</section>
		);
	}
	if (!insights.data?.enough || patterns.length === 0) return null;
	return (
		<section className={cn(card, "p-4 sm:p-5")}>
			<div className="mb-3 flex items-start justify-between gap-3">
				<h2 className="font-semibold">Ce que tes trades disent</h2>
				<Link
					href="/analyses"
					className={cn(buttonGhost, "text-primary hover:text-primary h-8")}
				>
					Toutes les analyses
					<ArrowRight className="size-4" />
				</Link>
			</div>
			<ul className="divide-border divide-y">
				{patterns.slice(0, 2).map((p) => (
					<PatternRow key={p.id} pattern={p} compact />
				))}
			</ul>
		</section>
	);
}

// ---------------------------------------------------------------------------
// « Et si… »

const GROUPS: { group: ScenarioGroup; label: string }[] = [
	{ group: "emotion", label: "Émotions" },
	{ group: "discipline", label: "Discipline" },
	{ group: "mistake", label: "Erreurs" },
	{ group: "limit", label: "Limites de la journée" },
];

const LIMITS = {
	losses: {
		values: [1, 2, 3],
		label: (n: number) =>
			`En t'arrêtant après ${n === 1 ? "une perte" : `${n} pertes d'affilée`}`,
		option: (n: number) => (n === 1 ? "1 perte" : `${n} pertes`),
		fallback: 2,
	},
	trades: {
		values: [2, 3, 5],
		label: (n: number) => `Au plus ${n} trades par jour`,
		option: (n: number) => `${n} trades`,
		fallback: 3,
	},
} as const;
type LimitKey = keyof typeof LIMITS;

/** Au départ : le piège qui t'a coûté le plus, déjà coché. */
function initialState(scenarios: Scenario[]) {
	const top = scenarios.find((s) => s.pnl < 0);
	const limits: Record<LimitKey, { on: boolean; value: number }> = {
		losses: { on: false, value: LIMITS.losses.fallback },
		trades: { on: false, value: LIMITS.trades.fallback },
	};
	const ids = new Set<string>();
	if (top?.variant)
		limits[top.variant.key] = { on: true, value: top.variant.value };
	else if (top) ids.add(top.id);
	return { ids, limits };
}

function WhatIfSection({
	whatIf,
	currency,
}: {
	whatIf: WhatIf;
	currency: string;
}) {
	const [state, setState] = useState(() => initialState(whatIf.scenarios));
	const byId = new Map(whatIf.scenarios.map((s) => [s.id, s]));
	const selected = [
		...state.ids,
		...(Object.keys(LIMITS) as LimitKey[])
			.filter((k) => state.limits[k].on)
			.map((k) => `${k}:${state.limits[k].value}`),
	];
	const result = applyWhatIf(whatIf.trades, selected);
	const gap = result.whatIf - result.real;

	const toggle = (id: string) =>
		setState((s) => {
			const ids = new Set(s.ids);
			if (ids.has(id)) ids.delete(id);
			else ids.add(id);
			return { ...s, ids };
		});
	const setLimit = (key: LimitKey, next: { on?: boolean; value?: number }) =>
		setState((s) => ({
			...s,
			limits: { ...s.limits, [key]: { ...s.limits[key], ...next } },
		}));

	return (
		<section className={cn(card, "p-5 sm:p-6")}>
			<h2 className="font-bold">Et si…</h2>
			<p className="text-muted-foreground text-sm">
				Coche un piège : on retire ces trades de ton historique, comme si tu ne
				les avais pas pris.
			</p>

			{whatIf.scenarios.length === 0 ? (
				<p className="bg-muted/50 mt-4 rounded-lg px-4 py-3 text-sm">
					Rien à retirer sur cette période : remplis le check-in et les erreurs
					de tes trades pour voir ce que tes pièges te coûtent.
				</p>
			) : (
				<>
					<dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
						<div>
							<dt className="text-muted-foreground text-xs">Résultat réel</dt>
							<dd
								className={cn(
									"mt-0.5 text-xl font-extrabold tabular-nums",
									pnlTone(result.real),
								)}
							>
								{money(result.real, currency, { signed: true, decimals: 0 })}
							</dd>
						</div>
						<div>
							<dt className="text-muted-foreground text-xs">Et si…</dt>
							<dd
								className={cn(
									"mt-0.5 text-xl font-extrabold tabular-nums",
									pnlTone(result.whatIf),
								)}
							>
								{money(result.whatIf, currency, { signed: true, decimals: 0 })}
							</dd>
						</div>
						<div className="col-span-2 sm:col-span-1">
							<dt className="text-muted-foreground text-xs">Écart</dt>
							<dd className="mt-0.5">
								<span
									className={cn(
										"text-xl font-extrabold tabular-nums",
										pnlTone(gap),
									)}
								>
									{money(gap, currency, { signed: true, decimals: 0 })}
								</span>
								<span className="text-muted-foreground block text-xs">
									{result.removed === 0
										? "aucun trade retiré"
										: `${result.removed} trade${result.removed > 1 ? "s" : ""} en moins`}
								</span>
							</dd>
						</div>
					</dl>

					<WhatIfChart
						curve={result.curve}
						currency={currency}
						className="mt-4"
					/>

					<div className="mt-6 space-y-5">
						{GROUPS.map(({ group, label }) => {
							const rows =
								group === "limit"
									? (Object.keys(LIMITS) as LimitKey[]).filter((k) =>
											whatIf.scenarios.some((s) => s.variant?.key === k),
										)
									: whatIf.scenarios.filter((s) => s.group === group);
							if (rows.length === 0) return null;
							return (
								<div key={group}>
									<p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
										{label}
									</p>
									<ul className="space-y-1.5">
										{group === "limit"
											? (rows as LimitKey[]).map((key) => {
													const l = state.limits[key];
													const s = byId.get(`${key}:${l.value}`);
													return (
														<ScenarioRow
															key={key}
															label={LIMITS[key].label(l.value)}
															on={l.on}
															trades={s?.trades ?? 0}
															pnl={s?.pnl ?? 0}
															currency={currency}
															onToggle={() => setLimit(key, { on: !l.on })}
														>
															<Segmented
																label={`Limite : ${LIMITS[key].label(l.value)}`}
																size="sm"
																value={String(l.value)}
																onChange={(v) =>
																	setLimit(key, { value: Number(v), on: true })
																}
																options={LIMITS[key].values.map((n) => ({
																	value: String(n),
																	label: LIMITS[key].option(n),
																}))}
															/>
														</ScenarioRow>
													);
												})
											: (rows as Scenario[]).map((s) => (
													<ScenarioRow
														key={s.id}
														label={s.label}
														on={state.ids.has(s.id)}
														trades={s.trades}
														pnl={s.pnl}
														currency={currency}
														onToggle={() => toggle(s.id)}
													/>
												))}
									</ul>
								</div>
							);
						})}
					</div>

					<p className="text-muted-foreground mt-5 text-xs">
						Hypothèse : on retire seulement ces trades. Sans eux, le reste de
						tes journées aurait pu se passer autrement. Un trade retiré par
						plusieurs cases ne compte qu'une fois.
					</p>
				</>
			)}
		</section>
	);
}

function ScenarioRow({
	label,
	on,
	trades,
	pnl,
	currency,
	onToggle,
	children,
}: {
	label: string;
	on: boolean;
	trades: number;
	pnl: number;
	currency: string;
	onToggle: () => void;
	children?: React.ReactNode;
}) {
	// Retirer des trades perdants fait gagner ; retirer des trades gagnants fait perdre.
	const effect = -pnl;
	return (
		<li
			className={cn(
				"flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2.5 transition",
				on ? "border-primary/50 bg-primary/5" : "border-border",
			)}
		>
			<button
				type="button"
				aria-pressed={on}
				onClick={onToggle}
				// basis-48 : sur petit écran, le choix de la limite passe à la ligne
				// au lieu d'écraser le texte.
				className="flex min-w-0 flex-1 basis-48 items-center gap-3 text-left"
			>
				<span
					className={cn(
						"flex size-4 shrink-0 items-center justify-center rounded border",
						on
							? "border-primary bg-primary text-primary-foreground"
							: "border-muted-foreground/50",
					)}
					aria-hidden
				>
					{on && <Check className="size-3" strokeWidth={3} />}
				</span>
				<span className="min-w-0">
					<span className="block text-sm font-medium">{label}</span>
					<span className="text-muted-foreground block text-xs">
						{trades === 0
							? "aucun trade concerné"
							: `${trades} trade${trades > 1 ? "s" : ""} · ${money(pnl, currency, { signed: true, decimals: 0 })}`}
					</span>
				</span>
			</button>
			{children}
			{trades > 0 && (
				<span
					className={cn(
						"ml-auto shrink-0 text-sm font-bold tabular-nums",
						pnlTone(effect),
					)}
				>
					{money(effect, currency, { signed: true, decimals: 0 })}
				</span>
			)}
		</li>
	);
}

// ---------------------------------------------------------------------------
// Courbe : réel et « et si », sur un même axe

const PLOT_H = 200;
const AXIS_H = 26;
const PAD_TOP = 14;
const PAD_RIGHT = 12;
const TOOLTIP_W = 190;
/** Contour de la couleur du fond : l'étiquette reste lisible sur une courbe. */
const LABEL_HALO = {
	paintOrder: "stroke",
	strokeWidth: 4,
	strokeLinejoin: "round",
} as const;

type CurvePoint = { day: string; real: number; whatIf: number };

function WhatIfChart({
	curve,
	currency,
	className,
}: {
	curve: CurvePoint[];
	currency: string;
	className?: string;
}) {
	const [ref, width] = useWidth();
	const [active, setActive] = useState<number | null>(null);
	const [showTable, setShowTable] = useState(false);

	const series: CurvePoint[] = [{ day: "", real: 0, whatIf: 0 }, ...curve];
	const values = series.flatMap((p) => [p.real, p.whatIf]);
	const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
	const yMin = ticks[0] ?? 0;
	const yMax = ticks[ticks.length - 1] ?? 1;
	const big = Math.max(Math.abs(yMin), Math.abs(yMax)) >= 10_000;
	const tickLabel = (v: number) =>
		big
			? money(v, currency, { compact: true })
			: money(v, currency, { decimals: 0 });
	const padLeft = Math.max(...ticks.map((t) => tickLabel(t).length)) * 7 + 12;
	const plotW = Math.max(0, width - padLeft - PAD_RIGHT);
	const x = (i: number) =>
		padLeft +
		(series.length > 1 ? (i / (series.length - 1)) * plotW : plotW / 2);
	const y = (v: number) =>
		PAD_TOP + (1 - (v - yMin) / (yMax - yMin || 1)) * (PLOT_H - PAD_TOP);
	const path = (key: "real" | "whatIf") =>
		series
			.map(
				(p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`,
			)
			.join(" ");

	const last = series[series.length - 1];
	const current = active === null ? null : series[active];
	const labelCount = Math.min(curve.length, width < 480 ? 3 : 5);
	const xLabels =
		labelCount <= 1
			? curve.length
				? [curve.length]
				: []
			: Array.from({ length: labelCount }, (_, k) =>
					Math.round(1 + (k * (curve.length - 1)) / (labelCount - 1)),
				);

	function onPointer(e: React.PointerEvent<SVGSVGElement>) {
		const rect = e.currentTarget.getBoundingClientRect();
		const i = Math.round(
			((e.clientX - rect.left - padLeft) / (plotW || 1)) * (series.length - 1),
		);
		setActive(Math.min(series.length - 1, Math.max(0, i)));
	}
	function onKey(e: React.KeyboardEvent) {
		if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
			e.preventDefault();
			const delta = e.key === "ArrowRight" ? 1 : -1;
			setActive((a) =>
				Math.min(
					series.length - 1,
					Math.max(0, (a ?? series.length - 1) + delta),
				),
			);
		} else if (e.key === "Escape") setActive(null);
	}

	const crosshairX = active === null ? 0 : x(active);
	const tooltipLeft = Math.max(
		0,
		Math.min(
			width - TOOLTIP_W,
			crosshairX + 12 + TOOLTIP_W <= width
				? crosshairX + 12
				: crosshairX - 12 - TOOLTIP_W,
		),
	);
	// Étiquettes de fin : celle de la courbe du haut au-dessus de son point,
	// l'autre en dessous, sans sortir du graphique ni se chevaucher.
	const realOnTop = (last?.real ?? 0) > (last?.whatIf ?? 0);
	const yEnds = last ? [y(last.real), y(last.whatIf)] : [0, 0];
	const topLabelY = Math.max(12, Math.min(...yEnds) - 8);
	const bottomLabelY = Math.min(PLOT_H - 4, Math.max(...yEnds) + 17);
	const endLabelsFit = bottomLabelY - topLabelY >= 14;

	return (
		<div className={className}>
			<div className="mb-2 flex flex-wrap items-center justify-between gap-3">
				{/* Légende : la couleur ET le trait distinguent les deux courbes */}
				<ul className="flex flex-wrap gap-4 text-xs">
					<li className="flex items-center gap-1.5">
						<svg width="18" height="6" aria-hidden="true">
							<line
								x1="1"
								x2="17"
								y1="3"
								y2="3"
								className="stroke-primary"
								strokeWidth={2}
							/>
						</svg>
						Réel
					</li>
					<li className="flex items-center gap-1.5">
						<svg width="18" height="6" aria-hidden="true">
							<line
								x1="1"
								x2="17"
								y1="3"
								y2="3"
								className="stroke-muted-foreground"
								strokeWidth={2}
								strokeDasharray="4 3"
							/>
						</svg>
						Et si…
					</li>
				</ul>
				<button
					type="button"
					className={cn(buttonGhost, "h-8")}
					aria-pressed={showTable}
					onClick={() => setShowTable((s) => !s)}
				>
					<Table2 className="size-4" />
					{showTable ? "Graphique" : "Tableau"}
				</button>
			</div>

			{showTable ? (
				<div className="max-h-72 overflow-auto">
					<table className="w-full text-sm tabular-nums">
						<thead className="bg-card sticky top-0">
							<tr className="text-muted-foreground border-border border-b text-left text-xs">
								<th className="py-2 font-medium">Jour</th>
								<th className="py-2 text-right font-medium">Réel cumulé</th>
								<th className="py-2 text-right font-medium">Et si… cumulé</th>
							</tr>
						</thead>
						<tbody>
							{[...curve].reverse().map((p) => (
								<tr
									key={p.day}
									className="border-border border-b last:border-0"
								>
									<td className="py-2">{dayLabel(p.day)}</td>
									<td className={cn("py-2 text-right", pnlTone(p.real))}>
										{money(p.real, currency, { signed: true })}
									</td>
									<td
										className={cn(
											"py-2 text-right font-semibold",
											pnlTone(p.whatIf),
										)}
									>
										{money(p.whatIf, currency, { signed: true })}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				<div
					ref={ref}
					className="focus-visible:ring-primary/20 relative rounded-lg outline-none focus-visible:ring-3"
					// biome-ignore lint/a11y/noNoninteractiveTabindex: le graphique se parcourt aux flèches du clavier.
					tabIndex={0}
					role="img"
					aria-label={`Résultat cumulé réel : ${money(last?.real ?? 0, currency, { signed: true })}. Et si : ${money(last?.whatIf ?? 0, currency, { signed: true })}. Flèches gauche et droite pour parcourir les jours.`}
					onKeyDown={onKey}
					onBlur={() => setActive(null)}
				>
					{width > 0 && (
						<svg
							width={width}
							height={PLOT_H + AXIS_H}
							className="block touch-pan-y select-none"
							onPointerMove={onPointer}
							onPointerDown={onPointer}
							onPointerLeave={() => setActive(null)}
							aria-hidden="true"
						>
							{ticks.map((t) => (
								<g key={t}>
									<line
										x1={padLeft}
										x2={width - PAD_RIGHT}
										y1={y(t)}
										y2={y(t)}
										className={
											t === 0 ? "stroke-muted-foreground/40" : "stroke-border"
										}
										strokeWidth={1}
										shapeRendering="crispEdges"
									/>
									<text
										x={padLeft - 10}
										y={y(t)}
										dy="0.32em"
										textAnchor="end"
										className="fill-muted-foreground font-mono text-[11px]"
									>
										{tickLabel(t)}
									</text>
								</g>
							))}

							{/* « Et si » en pointillé gris : c'est l'hypothèse, pas ce qui s'est passé. */}
							<path
								d={path("whatIf")}
								fill="none"
								className="stroke-muted-foreground transition-[d] duration-500"
								strokeWidth={2}
								strokeDasharray="5 4"
								strokeLinejoin="round"
								strokeLinecap="round"
							/>
							{/* Le réel, en couleur, passe au-dessus. */}
							<path
								d={path("real")}
								fill="none"
								className="stroke-primary"
								strokeWidth={2}
								strokeLinejoin="round"
								strokeLinecap="round"
							/>

							{xLabels.map((i) => {
								const p = series[i];
								if (!p) return null;
								const first = i === xLabels[0];
								const lastLabel = i === xLabels[xLabels.length - 1];
								return (
									<text
										key={i}
										x={x(i)}
										y={PLOT_H + 18}
										textAnchor={
											xLabels.length > 1 && first
												? "start"
												: lastLabel && xLabels.length > 1
													? "end"
													: "middle"
										}
										className="fill-muted-foreground font-mono text-[11px]"
									>
										{dayLabel(p.day, false)}
									</text>
								);
							})}

							{current && active !== null ? (
								<>
									<line
										x1={x(active)}
										x2={x(active)}
										y1={PAD_TOP - 6}
										y2={PLOT_H}
										className="stroke-muted-foreground/50"
										strokeWidth={1}
										shapeRendering="crispEdges"
									/>
									<circle
										cx={x(active)}
										cy={y(current.whatIf)}
										r={4.5}
										className="fill-muted-foreground stroke-card"
										strokeWidth={2}
									/>
									<circle
										cx={x(active)}
										cy={y(current.real)}
										r={5}
										className="fill-primary stroke-card"
										strokeWidth={2}
									/>
								</>
							) : (
								last && (
									<>
										<circle
											cx={x(series.length - 1)}
											cy={y(last.whatIf)}
											r={4}
											className="fill-muted-foreground stroke-card"
											strokeWidth={2}
										/>
										<circle
											cx={x(series.length - 1)}
											cy={y(last.real)}
											r={4.5}
											className="fill-primary stroke-card"
											strokeWidth={2}
										/>
										{endLabelsFit && (
											<>
												<text
													x={x(series.length - 1) - 8}
													y={realOnTop ? topLabelY : bottomLabelY}
													textAnchor="end"
													{...LABEL_HALO}
													className="fill-foreground stroke-card font-mono text-xs font-semibold"
												>
													Réel{" "}
													{money(last.real, currency, {
														signed: true,
														decimals: 0,
													})}
												</text>
												<text
													x={x(series.length - 1) - 8}
													y={realOnTop ? bottomLabelY : topLabelY}
													textAnchor="end"
													{...LABEL_HALO}
													className="fill-muted-foreground stroke-card font-mono text-xs"
												>
													Et si…{" "}
													{money(last.whatIf, currency, {
														signed: true,
														decimals: 0,
													})}
												</text>
											</>
										)}
									</>
								)
							)}
						</svg>
					)}

					{current && active !== null && (
						<div
							className="bg-popover text-popover-foreground border-border pointer-events-none absolute top-0 z-10 rounded-xl border px-3 py-2 text-xs shadow-lg"
							style={{ left: tooltipLeft, width: TOOLTIP_W }}
						>
							<p className="text-muted-foreground mb-1">
								{current.day
									? `Cumulé au ${dayLabel(current.day)}`
									: "Début de la période"}
							</p>
							<p className="flex justify-between gap-3">
								<span>Réel</span>
								<span className="font-mono font-semibold">
									{money(current.real, currency, { signed: true })}
								</span>
							</p>
							<p className="flex justify-between gap-3">
								<span className="text-muted-foreground">Et si…</span>
								<span className="font-mono font-semibold">
									{money(current.whatIf, currency, { signed: true })}
								</span>
							</p>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
