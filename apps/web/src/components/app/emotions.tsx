"use client";

import {
	EMOTION_BEFORE_INFO,
	SCORE_BAND_LABEL,
} from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, HeartPulse } from "lucide-react";
import Link from "next/link";

import { money, percent, pnlTone } from "@/lib/format";
import { useTRPC } from "@/utils/trpc";

import { ScoreBadge } from "./checkin";
import { ScopeFilters, useScopeAndPeriod } from "./scope-filters";
import { buttonPrimary, card, EmptyState, PageHeader } from "./ui";

const WEEKDAYS = [
	"Lundi",
	"Mardi",
	"Mercredi",
	"Jeudi",
	"Vendredi",
	"Samedi",
	"Dimanche",
];

type Row = {
	key: string;
	label: string;
	tag?: string;
	pnl: number;
	trades: number;
	wins: number;
	avgScore?: number | null;
};

/**
 * Résultat net par catégorie, en barres horizontales de part et d'autre de zéro.
 * Chaque montant est écrit en entier : la couleur ne fait que l'appuyer.
 */
function PnlBars({ rows, currency }: { rows: Row[]; currency: string }) {
	const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.pnl)));
	return (
		<ul className="divide-border divide-y">
			{rows.map((r) => {
				const width = `${(Math.abs(r.pnl) / maxAbs) * 50}%`;
				return (
					<li
						key={r.key}
						className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-3 sm:grid-cols-[10rem_1fr_7rem]"
					>
						<div className="min-w-0">
							<p className="truncate text-sm font-semibold">
								{r.label}
								{r.tag && (
									<span className="bg-loss-fill/10 text-loss ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
										{r.tag}
									</span>
								)}
							</p>
							<p className="text-muted-foreground text-xs">
								{r.trades} trade{r.trades > 1 ? "s" : ""} ·{" "}
								{percent(r.wins / r.trades)} gagnants
								{r.avgScore != null && <> · score {r.avgScore}</>}
							</p>
						</div>
						<p
							className={cn(
								"text-right text-sm font-bold tabular-nums sm:order-last",
								pnlTone(r.pnl),
							)}
						>
							{money(r.pnl, currency, { signed: true })}
						</p>
						{/* Barre : zéro au centre, pertes à gauche, gains à droite */}
						<div
							className="relative col-span-2 h-2.5 sm:col-span-1"
							aria-hidden="true"
						>
							<div className="bg-border absolute inset-y-[-3px] left-1/2 w-px" />
							{r.pnl !== 0 && (
								<div
									className={cn(
										"absolute inset-y-0",
										r.pnl > 0
											? "bg-gain-fill left-1/2 rounded-r"
											: "bg-loss-fill right-1/2 rounded-l",
									)}
									style={{ width }}
								/>
							)}
						</div>
					</li>
				);
			})}
		</ul>
	);
}

function Section({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
}) {
	return (
		<section className={cn(card, "p-5")}>
			<h2 className="font-bold">{title}</h2>
			{description && (
				<p className="text-muted-foreground text-sm">{description}</p>
			)}
			<div className="mt-2">{children}</div>
		</section>
	);
}

export function Emotions() {
	const trpc = useTRPC();
	const filters = useScopeAndPeriod();
	const { accounts, tz, selected, period } = filters;
	const stats = useQuery({
		...trpc.stats.emotions.queryOptions({
			scope: selected?.scope ?? { currency: "USD" },
			tz,
			period,
		}),
		enabled: !!selected,
		placeholderData: keepPreviousData,
	});

	const header = (
		<PageHeader
			title="Coût des émotions"
			description="Ce que chaque émotion te rapporte ou te coûte, en argent."
		/>
	);

	if (accounts.isPending || (selected && !stats.data)) {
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
					icon={<HeartPulse className="size-6" />}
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

	const s = stats.data;
	if (!s) return null;
	const currency = selected.currency;

	return (
		<div>
			{header}
			<ScopeFilters state={filters} />

			{s.closedTrades === 0 ? (
				<EmptyState
					icon={<HeartPulse className="size-6" />}
					title="Aucun trade clôturé sur cette période"
					description="Change de période, ou ajoute tes trades."
				/>
			) : s.checkedTrades === 0 ? (
				<EmptyState
					icon={<HeartPulse className="size-6" />}
					title="Remplis le check-in de tes trades"
					description="Pour chaque trade, indique ton émotion avant d'entrer : 15 secondes. C'est ce qui permet de chiffrer ce que tes émotions te coûtent."
					action={
						<Link href="/trades?emotion=none" className={buttonPrimary}>
							Voir les trades sans check-in
						</Link>
					}
				/>
			) : (
				<div
					className={cn(
						"space-y-4 transition-opacity",
						stats.isPlaceholderData && "opacity-60",
					)}
				>
					{/* Chiffre principal */}
					<section className={cn(card, "p-5 sm:p-6")}>
						<p className="text-muted-foreground text-sm font-medium">
							{s.emotional.pnl < 0
								? "Ce que tes émotions t'ont coûté"
								: "Tes trades émotionnels"}
						</p>
						<p
							className={cn(
								"mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl",
								pnlTone(s.emotional.pnl),
							)}
						>
							{money(s.emotional.pnl, currency, { signed: true })}
						</p>
						<p className="text-muted-foreground mt-2 text-sm">
							{s.emotional.trades} trade{s.emotional.trades > 1 ? "s" : ""} pris
							sous FOMO, revanche, euphorie, peur ou ennui.
							{s.composed.trades > 0 && (
								<>
									{" "}
									Tes trades calmes, confiants ou neutres&nbsp;:{" "}
									<span
										className={cn("font-semibold", pnlTone(s.composed.pnl))}
									>
										{money(s.composed.pnl, currency, { signed: true })}
									</span>
									.
								</>
							)}
						</p>
						{s.emotional.pnl < 0 && (
							<p className="mt-3 text-sm">
								Sans ces trades, ton résultat aurait été de{" "}
								<span className="font-bold">
									{money(s.all.pnl - s.emotional.pnl, currency, {
										signed: true,
									})}
								</span>{" "}
								au lieu de{" "}
								<span className="font-bold">
									{money(s.all.pnl, currency, { signed: true })}
								</span>
								.
							</p>
						)}
						{s.uncheckedTrades > 0 && (
							<Link
								href="/trades?emotion=none"
								className="text-primary mt-3 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
							>
								{s.uncheckedTrades} trade{s.uncheckedTrades > 1 ? "s" : ""} sans
								check-in ne {s.uncheckedTrades > 1 ? "sont" : "est"} pas compté
								{s.uncheckedTrades > 1 ? "s" : ""} ici
								<ArrowRight className="size-4" />
							</Link>
						)}
					</section>

					<div className="grid items-start gap-4 lg:grid-cols-2">
						<Section
							title="Par émotion"
							description="L'émotion que tu ressentais juste avant d'entrer."
						>
							<PnlBars
								currency={currency}
								rows={s.byEmotion.map((e) => ({
									key: e.emotion,
									label: EMOTION_BEFORE_INFO[e.emotion].label,
									tag: EMOTION_BEFORE_INFO[e.emotion].risky
										? "à risque"
										: undefined,
									pnl: e.pnl,
									trades: e.trades,
									wins: e.wins,
									avgScore: e.avgScore,
								}))}
							/>
						</Section>

						<Section
							title="Par score"
							description="Le score note ton comportement : discipline, émotions, exécution."
						>
							<PnlBars
								currency={currency}
								rows={s.byScoreBand
									.filter((b) => b.trades > 0)
									.map((b) => ({
										key: b.band,
										label: `Score ${SCORE_BAND_LABEL[b.band].toLowerCase()}`,
										pnl: b.pnl,
										trades: b.trades,
										wins: b.wins,
									}))}
							/>
							{s.avgScore !== null && (
								<p className="text-muted-foreground mt-2 flex items-center gap-2 text-sm">
									Score moyen sur la période <ScoreBadge score={s.avgScore} />
								</p>
							)}
						</Section>

						<Section
							title="Par jour de la semaine"
							description="Repère les jours où tu ferais mieux de ne pas trader."
						>
							<PnlBars
								currency={currency}
								rows={s.byWeekday.map((w) => ({
									key: String(w.weekday),
									label: WEEKDAYS[w.weekday - 1] ?? String(w.weekday),
									pnl: w.pnl,
									trades: w.trades,
									wins: w.wins,
								}))}
							/>
						</Section>

						<Section
							title="Par heure d'entrée"
							description="L'heure à laquelle tu as ouvert le trade."
						>
							<PnlBars
								currency={currency}
								rows={s.byHour.map((h) => ({
									key: String(h.hour),
									label: `${h.hour} h – ${h.hour + 1} h`,
									pnl: h.pnl,
									trades: h.trades,
									wins: h.wins,
								}))}
							/>
						</Section>
					</div>
				</div>
			)}
		</div>
	);
}
