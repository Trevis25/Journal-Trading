"use client";

import { EMOTION_BEFORE_INFO } from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
	ArrowRight,
	Check,
	LineChart,
	Plus,
	Upload,
	Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import {
	dayLabel,
	money,
	number,
	percent,
	pnlTone,
	rMultiple,
	timeLabel,
} from "@/lib/format";
import {
	browserTimezone,
	type DashboardStats,
	type Scope,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";
import { InsightsPreview } from "../analyses";
import { ScoreBadge, scoreTone } from "../checkin";
import { PropTracker } from "../prop-tracker";
import { WeekReminder } from "../review";
import { ScopeFilters, useScopeAndPeriod } from "../scope-filters";
import {
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	PageHeader,
	SideBadge,
} from "../ui";
import { DailyBars } from "./daily-bars";
import { EquityChart } from "./equity-chart";
import { ProfitDonut, WinRateGauge } from "./gauges";
import { PnlCalendar } from "./pnl-calendar";

const tile = cn(card, "min-w-0 p-3 sm:p-4");
const tileLabel =
	"text-muted-foreground truncate text-xs font-medium sm:text-sm";
const tileValue =
	"mt-1 truncate font-mono text-lg font-semibold tracking-tight sm:text-xl";

export function Dashboard() {
	const trpc = useTRPC();
	const filters = useScopeAndPeriod();
	const { accounts, tz, selected, period } = filters;
	const [today] = useState(() =>
		new Date().toLocaleDateString("fr-FR", {
			weekday: "long",
			day: "numeric",
			month: "long",
		}),
	);

	const stats = useQuery({
		...trpc.stats.dashboard.queryOptions({
			scope: selected?.scope ?? { currency: "USD" },
			tz,
			period,
		}),
		enabled: !!selected,
		placeholderData: keepPreviousData,
	});

	if (accounts.isPending) {
		return (
			<div>
				<PageHeader title="Tableau de bord" />
				<div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
					{[0, 1, 2, 3, 4, 5].map((i) => (
						<div
							key={i}
							className="bg-muted/60 h-28 animate-pulse rounded-xl"
						/>
					))}
				</div>
			</div>
		);
	}

	if (accounts.isError) {
		return (
			<div>
				<PageHeader title="Tableau de bord" />
				<EmptyState
					icon={<LineChart className="size-6" />}
					title="Impossible de charger ton tableau de bord"
					description="Vérifie ta connexion puis recharge la page."
				/>
			</div>
		);
	}

	if (!selected) return <GettingStarted hasAccount={false} />;
	if (accounts.data?.every((a) => a.tradeCount === 0))
		return <GettingStarted hasAccount />;

	const s = stats.data;
	const currency = selected.currency;
	const accountId =
		"accountId" in selected.scope ? selected.scope.accountId : undefined;

	return (
		<div>
			<header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
				<div>
					<h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
						Tableau de bord
					</h1>
					<p className="text-muted-foreground mt-0.5 text-sm first-letter:uppercase">
						{today}
					</p>
				</div>
				<div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
					<ScopeFilters state={filters} className="mb-0 w-full sm:w-auto" />
					<Link
						href="/import"
						className={cn(
							buttonSecondary,
							"hidden h-9 rounded-lg sm:inline-flex",
						)}
					>
						<Upload className="size-4" />
						Importer
					</Link>
				</div>
			</header>

			{!s ? (
				<div className="bg-muted/60 h-72 animate-pulse rounded-xl" />
			) : (
				<div
					className={cn(
						"space-y-3 transition-opacity",
						stats.isPlaceholderData && "opacity-60",
					)}
				>
					{/* Revue de la semaine à faire, ou objectif de la semaine */}
					<WeekReminder tz={tz} />
					<Kpis stats={s} currency={currency} />
					{/* Challenges et comptes financés : la marge avant chaque règle */}
					<PropTracker scope={selected.scope} />
					{/* Les pièges qui ressortent de l'historique (page Analyses) */}
					<InsightsPreview scope={selected.scope} period={period} tz={tz} />
					<div
						className="stagger flex flex-wrap gap-3"
						style={{ "--base": "300ms" } as React.CSSProperties}
					>
						<ScoreCard
							stats={s}
							currency={currency}
							className="flex-[1_1_280px]"
						/>
						<EquityChart
							points={s.equity}
							currency={currency}
							className="flex-[2_1_400px]"
						/>
						<DailyBars
							points={s.equity}
							currency={currency}
							className="flex-[2_1_400px]"
						/>
					</div>
					<div
						className="stagger flex flex-wrap items-start gap-3"
						style={{ "--base": "450ms" } as React.CSSProperties}
					>
						<RecentTrades scope={selected.scope} className="flex-[2_1_380px]" />
						<div className="min-w-0 flex-[3_1_460px]">
							<PnlCalendar
								scope={selected.scope}
								currency={currency}
								accountId={accountId}
							/>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function Kpis({
	stats: s,
	currency,
}: {
	stats: DashboardStats;
	currency: string;
}) {
	const days = s.equity.slice(-20);
	const ratio = s.avgWin !== null && s.avgLoss ? s.avgWin / s.avgLoss : null;
	return (
		<section
			aria-label="Indicateurs"
			className="stagger grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 min-[86rem]:grid-cols-[1.25fr_repeat(5,minmax(0,1fr))]"
		>
			<div className={tile}>
				<p className={tileLabel}>Résultat net</p>
				<p className={cn(tileValue, pnlTone(s.netPnl))}>
					{money(s.netPnl, currency, { signed: true })}
				</p>
				<p className="text-muted-foreground mt-1.5 text-xs">
					<span className="font-mono">{number(s.tradeCount)}</span> trade
					{s.tradeCount > 1 ? "s" : ""} clôturé{s.tradeCount > 1 ? "s" : ""}
					{s.openTrades > 0 && (
						<>
							{" · "}
							<Link
								href="/trades?resultat=open"
								className="text-primary font-semibold hover:underline"
							>
								{s.openTrades} en cours
							</Link>
						</>
					)}
				</p>
			</div>

			<div className={tile}>
				<p className={tileLabel}>Taux de réussite</p>
				<div className="flex items-end justify-between gap-2">
					<div className="min-w-0">
						<p className={tileValue}>
							{s.winRate === null ? "—" : percent(s.winRate)}
						</p>
						<p className="mt-1.5 font-mono text-xs">
							<span className="text-gain font-semibold">{s.wins}</span>
							<span className="text-muted-foreground"> / </span>
							<span className="text-loss font-semibold">{s.losses}</span>
							{s.breakevens > 0 && (
								<span className="text-muted-foreground">
									{" "}
									· {s.breakevens} à 0
								</span>
							)}
						</p>
					</div>
					<WinRateGauge
						wins={s.wins}
						losses={s.losses}
						breakevens={s.breakevens}
					/>
				</div>
			</div>

			<div className={tile}>
				<p className={tileLabel}>Profit factor</p>
				<div className="flex items-end justify-between gap-2">
					<div className="min-w-0">
						<p className={tileValue}>
							{s.profitFactor !== null
								? number(s.profitFactor, 2)
								: s.wins > 0
									? "∞"
									: "—"}
						</p>
						<p className="text-muted-foreground mt-1.5 text-xs">
							gains ÷ pertes
						</p>
					</div>
					<ProfitDonut grossProfit={s.grossProfit} grossLoss={s.grossLoss} />
				</div>
			</div>

			<div className={tile}>
				<p className={tileLabel}>Jours gagnants</p>
				<p className={tileValue}>
					{s.equity.length ? (
						<>
							{s.winningDays}
							<span className="text-muted-foreground text-base">
								{" "}
								/ {s.equity.length}
							</span>
						</>
					) : (
						"—"
					)}
				</p>
				{days.length > 0 && (
					<div
						className="mt-2.5 flex h-2 gap-0.5"
						role="img"
						aria-label={`Derniers jours : ${days.filter((d) => d.pnl > 0).length} gagnants sur ${days.length}`}
					>
						{days.map((d) => (
							<span
								key={d.day}
								className={cn(
									"flex-1 rounded-sm",
									d.pnl > 0
										? "bg-gain-fill"
										: d.pnl < 0
											? "bg-loss-fill"
											: "bg-muted-foreground/40",
								)}
							/>
						))}
					</div>
				)}
			</div>

			<div className={tile}>
				<p className={tileLabel} title="Gain moyen ÷ perte moyenne">
					Gain / perte moy.
				</p>
				<p className={tileValue}>{ratio === null ? "—" : number(ratio, 2)}</p>
				{s.avgWin !== null && s.avgLoss !== null ? (
					<>
						<div className="mt-2 flex h-1.5 gap-0.5" aria-hidden="true">
							<span
								className="bg-gain-fill rounded-l-full"
								style={{ flexGrow: s.avgWin }}
							/>
							<span
								className="bg-loss-fill rounded-r-full"
								style={{ flexGrow: s.avgLoss }}
							/>
						</div>
						<p className="mt-1 flex justify-between gap-2 font-mono text-xs font-semibold">
							<span className="text-gain">{money(s.avgWin, currency)}</span>
							<span className="text-loss">
								{money(-s.avgLoss, currency, { signed: true })}
							</span>
						</p>
					</>
				) : (
					<p className="text-muted-foreground mt-1.5 text-xs">
						Il faut au moins un gain et une perte.
					</p>
				)}
			</div>

			<div className={tile}>
				<p className={tileLabel}>Drawdown max</p>
				<p className={cn(tileValue, s.maxDrawdown > 0 && "text-loss")}>
					{s.maxDrawdown > 0
						? money(-s.maxDrawdown, currency, { signed: true })
						: money(0, currency)}
				</p>
				<p className="text-muted-foreground mt-1.5 text-xs">
					{s.avgR !== null ? (
						<>
							R moyen <span className="font-mono">{rMultiple(s.avgR)}</span>
						</>
					) : (
						"Plus forte baisse depuis un sommet"
					)}
				</p>
			</div>
		</section>
	);
}

/** Score du trader : la moyenne, ses trois parties, et ce que coûtent les émotions. */
function ScoreCard({
	stats: s,
	currency,
	className,
}: {
	stats: DashboardStats;
	currency: string;
	className?: string;
}) {
	const parts = [
		{ label: "Discipline", value: s.scoreParts.discipline, max: 40 },
		{ label: "Psychologie", value: s.scoreParts.psychology, max: 40 },
		{ label: "Exécution", value: s.scoreParts.execution, max: 20 },
	];
	return (
		<section
			className={cn(card, "flex min-w-0 flex-col gap-4 p-4 sm:p-5", className)}
		>
			<div className="flex items-baseline justify-between gap-2">
				<h2 className="font-semibold">Score du trader</h2>
				<span className="text-muted-foreground text-xs">
					{s.scoredTrades > 0 && (
						<>
							<span className="font-mono">{s.scoredTrades}</span> trade
							{s.scoredTrades > 1 ? "s" : ""} noté
							{s.scoredTrades > 1 ? "s" : ""}
						</>
					)}
				</span>
			</div>
			{s.avgScore === null ? (
				<p className="text-muted-foreground text-sm">
					Remplis le check-in émotionnel de tes trades (15 secondes chacun) pour
					obtenir ton score sur 100.{" "}
					<Link
						href="/trades?emotion=none"
						className="text-primary font-semibold hover:underline"
					>
						Trades sans check-in
					</Link>
				</p>
			) : (
				<>
					<p className="flex items-baseline gap-2">
						<span
							className={cn(
								"font-mono text-5xl leading-none font-semibold tracking-tight",
								scoreTone(s.avgScore),
							)}
						>
							{s.avgScore}
						</span>
						<span className="text-muted-foreground font-mono text-sm">
							/ 100
						</span>
					</p>
					<div className="space-y-2.5">
						{parts.map((p, i) => (
							<div key={p.label}>
								<div className="flex justify-between text-xs">
									<span className="font-medium">{p.label}</span>
									<span className="text-muted-foreground font-mono">
										{p.value === null ? "—" : `${p.value} / ${p.max}`}
									</span>
								</div>
								<div className="bg-primary/15 mt-1 h-1.5 overflow-hidden rounded-full">
									{p.value !== null && (
										<div
											className="grow-x bg-primary h-full rounded-full"
											style={
												{
													width: `${(p.value / p.max) * 100}%`,
													"--i": i,
													"--delay": "300ms",
												} as React.CSSProperties
											}
										/>
									)}
								</div>
							</div>
						))}
					</div>
				</>
			)}
			<Link
				href="/emotions"
				className="border-border group mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm"
			>
				<span className="text-muted-foreground group-hover:text-foreground inline-flex items-center gap-1 transition">
					Coût des émotions
					<ArrowRight className="size-3.5" />
				</span>
				<span
					className={cn(
						"font-mono font-semibold",
						s.emotional.trades
							? pnlTone(s.emotional.pnl)
							: "text-muted-foreground",
					)}
				>
					{s.emotional.trades
						? money(s.emotional.pnl, currency, { signed: true })
						: "—"}
				</span>
			</Link>
		</section>
	);
}

function RecentTrades({
	scope,
	className,
}: {
	scope: Scope;
	className?: string;
}) {
	const trpc = useTRPC();
	const [tz] = useState(browserTimezone);
	const [tab, setTab] = useState<"recent" | "open">("recent");
	const list = useQuery({
		...trpc.trades.list.queryOptions({
			tz,
			...("accountId" in scope
				? { accountId: scope.accountId }
				: { currency: scope.currency }),
			...(tab === "open" ? { result: "open" as const } : {}),
			pageSize: 7,
		}),
		placeholderData: keepPreviousData,
	});
	const items = list.data?.items ?? [];
	const tabs = [
		["recent", "Derniers trades"],
		["open", "Positions ouvertes"],
	] as const;

	return (
		<section className={cn(card, "min-w-0 p-4 sm:p-5", className)}>
			<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
				<div
					role="tablist"
					aria-label="Trades"
					className="border-border bg-background/60 flex gap-0.5 rounded-lg border p-0.5"
				>
					{tabs.map(([key, label]) => (
						<button
							key={key}
							type="button"
							role="tab"
							aria-selected={tab === key}
							onClick={() => setTab(key)}
							className={cn(
								"rounded-md px-2.5 py-1 text-sm font-semibold transition",
								tab === key
									? "bg-accent text-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{label}
						</button>
					))}
				</div>
				<Link
					href="/trades"
					className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
				>
					Tout voir
					<ArrowRight className="size-4" />
				</Link>
			</div>
			{items.length === 0 ? (
				<p className="text-muted-foreground py-10 text-center text-sm">
					{list.isPending
						? "Chargement…"
						: tab === "open"
							? "Aucune position ouverte."
							: "Aucun trade."}
				</p>
			) : (
				<table
					className={cn(
						"w-full border-collapse text-sm transition-opacity",
						list.isPlaceholderData && "opacity-60",
					)}
				>
					<thead>
						<tr className="text-muted-foreground border-border border-b text-left text-xs">
							<th scope="col" className="py-2 pr-2 font-medium">
								Date
							</th>
							<th scope="col" className="py-2 pr-2 font-medium">
								Symbole
							</th>
							<th
								scope="col"
								className="hidden py-2 pr-2 font-medium md:table-cell"
							>
								Émotion
							</th>
							<th
								scope="col"
								className="hidden py-2 pr-2 text-center font-medium sm:table-cell"
							>
								Score
							</th>
							<th scope="col" className="py-2 text-right font-medium">
								Résultat
							</th>
						</tr>
					</thead>
					<tbody>
						{items.map((t) => (
							<tr
								key={t.id}
								className="border-border/60 hover:bg-accent/40 border-b last:border-0"
							>
								<td className="text-muted-foreground py-2.5 pr-2 font-mono text-xs whitespace-nowrap">
									{dayLabel(t.day, false)}
									<span className="hidden sm:inline">
										{" "}
										{timeLabel(t.closedAt ?? t.openedAt)}
									</span>
								</td>
								<td className="py-2.5 pr-2">
									<Link
										href={`/trades/${t.id}`}
										className="inline-flex items-center gap-1.5 hover:underline"
									>
										<span className="font-mono font-semibold">{t.symbol}</span>
										<SideBadge side={t.side} />
									</Link>
								</td>
								<td className="text-muted-foreground hidden py-2.5 pr-2 md:table-cell">
									{t.emotionBefore
										? EMOTION_BEFORE_INFO[t.emotionBefore].label
										: "—"}
								</td>
								<td className="hidden py-2.5 pr-2 text-center sm:table-cell">
									<ScoreBadge score={t.score} className="font-mono" />
								</td>
								<td
									className={cn(
										"py-2.5 text-right font-mono font-semibold whitespace-nowrap",
										pnlTone(t.pnl),
									)}
								>
									{t.pnl === null ? (
										<span className="text-primary font-sans text-xs">
											En cours
										</span>
									) : (
										money(t.pnl, t.currency, { signed: true })
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}

/** Premiers pas : créer un compte, puis saisir ou importer ses trades. */
function GettingStarted({ hasAccount }: { hasAccount: boolean }) {
	const steps = [
		{
			done: hasAccount,
			title: "Crée ton compte de trading",
			text: "Perso, challenge ou compte financé de prop firm.",
			href: "/comptes?nouveau=1" as Route,
			cta: "Créer un compte",
			icon: Wallet,
		},
		{
			done: false,
			title: "Saisis ou importe tes trades",
			text: "20 secondes par trade, ou ton relevé MetaTrader, cTrader ou CSV d'un coup.",
			href: "/trades/nouveau" as Route,
			cta: "Ajouter un trade",
			icon: Plus,
		},
	];
	const current = steps.findIndex((st) => !st.done);
	return (
		<div>
			<PageHeader
				title="Bienvenue"
				description="Deux étapes, et ton tableau de bord se remplit tout seul."
			/>
			<div className={cn(card, "divide-border divide-y")}>
				{steps.map((st, i) => (
					<div
						key={st.title}
						className="flex flex-wrap items-center gap-4 p-5 sm:p-6"
					>
						<div
							className={cn(
								"flex size-10 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold",
								st.done
									? "bg-gain-fill/15 text-gain"
									: i === current
										? "bg-primary text-primary-foreground"
										: "bg-muted text-muted-foreground",
							)}
						>
							{st.done ? <Check className="size-5" /> : i + 1}
						</div>
						<div className="min-w-48 flex-1">
							<p
								className={cn(
									"font-semibold",
									st.done && "text-muted-foreground line-through",
								)}
							>
								{st.title}
							</p>
							<p className="text-muted-foreground text-sm">{st.text}</p>
						</div>
						{i === current && (
							<div className="flex flex-wrap gap-2">
								<Link href={st.href} className={buttonPrimary}>
									<st.icon className="size-4" />
									{st.cta}
								</Link>
								{i === 1 && (
									<Link href="/import" className={buttonSecondary}>
										<Upload className="size-4" />
										Importer un fichier
									</Link>
								)}
							</div>
						)}
					</div>
				))}
			</div>
			<div className="text-muted-foreground mt-6 flex items-center gap-2 text-sm">
				<LineChart className="size-4" />
				Ensuite&nbsp;: résultat net, score, courbe, résultats par jour et
				calendrier de tes trades.
			</div>
		</div>
	);
}
