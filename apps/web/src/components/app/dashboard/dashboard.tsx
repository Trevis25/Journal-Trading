"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
	ArrowRight,
	Check,
	HeartPulse,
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
} from "@/lib/format";
import {
	browserTimezone,
	type DashboardStats,
	type Scope,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { scoreTone } from "../checkin";
import { RulesToday } from "../rules-today";
import { ScopeFilters, useScopeAndPeriod } from "../scope-filters";
import {
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	PageHeader,
	SideBadge,
} from "../ui";
import { EquityChart } from "./equity-chart";
import { PnlCalendar } from "./pnl-calendar";

export function Dashboard() {
	const trpc = useTRPC();
	const filters = useScopeAndPeriod();
	const { accounts, tz, selected, period } = filters;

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
				<div className="grid gap-4 lg:grid-cols-4">
					{[0, 1, 2, 3].map((i) => (
						<div
							key={i}
							className="bg-muted/60 h-32 animate-pulse rounded-2xl"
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
			<PageHeader title="Tableau de bord" />

			<RulesToday className="mb-5" />
			<ScopeFilters state={filters} />

			{!s ? (
				<div className="bg-muted/60 h-72 animate-pulse rounded-2xl" />
			) : (
				<div
					className={cn(
						"space-y-4 transition-opacity",
						stats.isPlaceholderData && "opacity-60",
					)}
				>
					<Kpis stats={s} currency={currency} />
					<EmotionCost stats={s} currency={currency} />
					<EquityChart points={s.equity} currency={currency} />
					<div className="grid items-start gap-4 lg:grid-cols-3">
						<div className="lg:col-span-2">
							<PnlCalendar
								scope={selected.scope}
								currency={currency}
								accountId={accountId}
							/>
						</div>
						<RecentTrades scope={selected.scope} />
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
	const m = (v: number | null, signed = false) =>
		v === null ? "—" : money(v, currency, { signed });
	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			{/* Chiffre principal : un seul par vue */}
			<div className={cn(card, "p-5 sm:col-span-2")}>
				<p className="text-muted-foreground text-sm font-medium">
					Résultat net
				</p>
				<p
					className={cn(
						"mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl",
						pnlTone(s.netPnl),
					)}
				>
					{money(s.netPnl, currency, { signed: true })}
				</p>
				<p className="text-muted-foreground mt-2 text-sm">
					{number(s.tradeCount)} trade{s.tradeCount > 1 ? "s" : ""} clôturé
					{s.tradeCount > 1 ? "s" : ""}
					{s.expectancy !== null && (
						<> · {m(s.expectancy, true)} en moyenne par trade</>
					)}
					{s.equity.length > 0 && (
						<>
							{" "}
							· {s.winningDays} jour{s.winningDays > 1 ? "s" : ""} gagnant
							{s.winningDays > 1 ? "s" : ""} sur {s.equity.length}
						</>
					)}
					{s.openTrades > 0 && (
						<>
							{" "}
							·{" "}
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

			<Tile
				label="Score moyen"
				value={s.avgScore === null ? "—" : `${s.avgScore} / 100`}
				valueClassName={scoreTone(s.avgScore)}
				hint={
					s.scoredTrades
						? `Sur ${s.scoredTrades} trade${s.scoredTrades > 1 ? "s" : ""} avec check-in. Il note ton comportement, pas ton résultat.`
						: "Remplis le check-in émotionnel de tes trades pour obtenir ton score."
				}
			>
				{s.avgScore !== null && (
					<div className="bg-primary/15 mt-3 h-2 overflow-hidden rounded-full">
						<div
							className="bg-primary h-full rounded-full"
							style={{ width: `${s.avgScore}%` }}
						/>
					</div>
				)}
			</Tile>
			<Tile
				label="Taux de réussite"
				value={s.winRate === null ? "—" : percent(s.winRate)}
				hint={`${s.wins} gagnant${s.wins > 1 ? "s" : ""} · ${s.losses} perdant${s.losses > 1 ? "s" : ""}${s.breakevens ? ` · ${s.breakevens} à zéro` : ""}`}
			>
				{s.tradeCount > 0 && (
					<div
						className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
						role="img"
						aria-label={`${s.wins} gagnants, ${s.breakevens} à zéro, ${s.losses} perdants`}
					>
						{s.wins > 0 && (
							<div
								className="bg-gain-fill rounded-full"
								style={{ flexGrow: s.wins }}
							/>
						)}
						{s.breakevens > 0 && (
							<div
								className="bg-muted-foreground/30 rounded-full"
								style={{ flexGrow: s.breakevens }}
							/>
						)}
						{s.losses > 0 && (
							<div
								className="bg-loss-fill rounded-full"
								style={{ flexGrow: s.losses }}
							/>
						)}
					</div>
				)}
			</Tile>
			<Tile
				label="Profit factor"
				value={
					s.profitFactor !== null
						? number(s.profitFactor, 2)
						: s.wins > 0
							? "∞"
							: "—"
				}
				hint={`${
					s.profitFactor === null && s.wins > 0
						? "Aucune perte sur la période."
						: "Gains ÷ pertes. Au-dessus de 1, tu gagnes de l'argent."
				}${s.avgR !== null ? ` R moyen\u00a0: ${rMultiple(s.avgR)}.` : ""}`}
			/>
			<Tile
				label="Gain moyen"
				value={m(s.avgWin)}
				tone="gain"
				hint={
					s.bestTrade !== null && s.bestTrade > 0
						? `Meilleur trade\u00a0: ${m(s.bestTrade, true)}`
						: "Par trade gagnant"
				}
			/>
			<Tile
				label="Perte moyenne"
				value={
					s.avgLoss === null
						? "—"
						: money(-s.avgLoss, currency, { signed: true })
				}
				tone="loss"
				hint={
					s.worstTrade !== null && s.worstTrade < 0
						? `Pire trade\u00a0: ${m(s.worstTrade, true)}`
						: "Par trade perdant"
				}
			/>
			<Tile
				label="Drawdown max"
				value={
					s.maxDrawdown > 0
						? money(-s.maxDrawdown, currency, { signed: true })
						: m(0)
				}
				hint="Plus forte baisse depuis un sommet. À surveiller en prop firm."
			/>
		</div>
	);
}

/** Le lien avec l'argent : ce que les trades émotionnels ont coûté sur la période. */
function EmotionCost({
	stats: s,
	currency,
}: {
	stats: DashboardStats;
	currency: string;
}) {
	if (s.tradeCount === 0) return null;
	if (s.scoredTrades === 0) {
		return (
			<Link
				href="/trades?emotion=none"
				className={cn(
					card,
					"hover:border-primary/40 flex flex-wrap items-center gap-3 p-5 transition",
				)}
			>
				<HeartPulse className="text-primary size-5 shrink-0" />
				<p className="min-w-48 flex-1 text-sm">
					<span className="font-bold">
						Découvre ce que tes émotions te coûtent.
					</span>{" "}
					<span className="text-muted-foreground">
						Remplis le check-in émotionnel de tes trades (15 secondes chacun).
					</span>
				</p>
				<ArrowRight className="text-primary size-4" />
			</Link>
		);
	}
	const cost = s.emotional.pnl;
	return (
		<Link
			href="/emotions"
			className={cn(
				card,
				"hover:border-primary/40 flex flex-wrap items-center gap-x-6 gap-y-2 p-5 transition",
			)}
		>
			<div className="min-w-48 flex-1">
				<p className="text-muted-foreground text-sm font-medium">
					{cost < 0
						? "Ce que tes émotions t'ont coûté"
						: "Tes trades émotionnels"}
				</p>
				<p className={cn("mt-1 text-2xl font-bold", pnlTone(cost))}>
					{money(cost, currency, { signed: true })}
				</p>
				<p className="text-muted-foreground mt-1 text-xs">
					{s.emotional.trades} trade{s.emotional.trades > 1 ? "s" : ""} pris
					sous FOMO, revanche, euphorie, peur ou ennui
					{s.lowScore.trades > 0 && (
						<>
							{" "}
							· trades notés sous 50&nbsp;:{" "}
							{money(s.lowScore.pnl, currency, { signed: true })}
						</>
					)}
				</p>
			</div>
			<span className="text-primary inline-flex items-center gap-1 text-sm font-semibold">
				Voir le détail
				<ArrowRight className="size-4" />
			</span>
		</Link>
	);
}

function Tile({
	label,
	value,
	hint,
	tone,
	valueClassName,
	children,
}: {
	label: string;
	value: string;
	hint?: string;
	tone?: "gain" | "loss";
	valueClassName?: string;
	children?: React.ReactNode;
}) {
	return (
		<div className={cn(card, "p-5")}>
			<p className="text-muted-foreground text-sm font-medium">{label}</p>
			<p
				className={cn(
					"mt-1 text-2xl font-bold tracking-tight",
					value !== "—" && tone === "gain" && "text-gain",
					value !== "—" && tone === "loss" && "text-loss",
					valueClassName,
				)}
			>
				{value}
			</p>
			{children}
			{hint && <p className="text-muted-foreground mt-2 text-xs">{hint}</p>}
		</div>
	);
}

function RecentTrades({ scope }: { scope: Scope }) {
	const trpc = useTRPC();
	const [tz] = useState(browserTimezone);
	const recent = useQuery({
		...trpc.trades.list.queryOptions({
			tz,
			...("accountId" in scope
				? { accountId: scope.accountId }
				: { currency: scope.currency }),
			pageSize: 6,
		}),
		placeholderData: keepPreviousData,
	});
	const items = recent.data?.items ?? [];

	return (
		<section className={cn(card, "p-5")}>
			<div className="mb-3 flex items-center justify-between">
				<h2 className="font-bold">Derniers trades</h2>
				<Link
					href="/trades"
					className="text-primary inline-flex items-center gap-1 text-sm font-semibold hover:underline"
				>
					Tout voir
					<ArrowRight className="size-4" />
				</Link>
			</div>
			{items.length === 0 ? (
				<p className="text-muted-foreground py-6 text-center text-sm">
					Aucun trade.
				</p>
			) : (
				<ul className="divide-border -mx-2 divide-y">
					{items.map((t) => (
						<li key={t.id}>
							<Link
								href={`/trades/${t.id}`}
								className="hover:bg-muted/50 flex items-center gap-3 rounded-lg px-2 py-2.5"
							>
								<div className="min-w-0 flex-1">
									<div className="flex items-center gap-2">
										<span className="truncate font-semibold">{t.symbol}</span>
										<SideBadge side={t.side} />
									</div>
									<p className="text-muted-foreground text-xs">
										{dayLabel(t.day)}
									</p>
								</div>
								{t.pnl === null ? (
									<span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs font-semibold">
										En cours
									</span>
								) : (
									<span
										className={cn(
											"text-sm font-semibold tabular-nums",
											pnlTone(t.pnl),
										)}
									>
										{money(t.pnl, t.currency, { signed: true })}
									</span>
								)}
							</Link>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

/** Premiers pas : créer un compte, puis saisir un premier trade. */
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
				title="Bienvenue 👋"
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
								"flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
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
									"font-bold",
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
				Ensuite&nbsp;: résultat net, taux de réussite, courbe et calendrier de
				tes trades.
			</div>
		</div>
	);
}
