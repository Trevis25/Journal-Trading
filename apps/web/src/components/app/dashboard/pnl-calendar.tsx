"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { dayLabel, money, pnlTone, toDayKey } from "@/lib/format";
import { browserTimezone, type Scope } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { ScoreBadge, scoreTone } from "../checkin";
import { buttonGhost, card } from "../ui";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const monthKey = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Calendrier du mois : résultat et nombre de trades par jour, total par semaine. */
export function PnlCalendar({
	scope,
	currency,
	accountId,
}: {
	scope: Scope;
	currency: string;
	/** Compte à pré-filtrer quand on ouvre la liste des trades d'un jour. */
	accountId?: string;
}) {
	const trpc = useTRPC();
	const [tz] = useState(browserTimezone);
	const [month, setMonth] = useState(() => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth(), 1);
	});

	const calendar = useQuery({
		...trpc.stats.calendar.queryOptions({ scope, tz, month: monthKey(month) }),
		placeholderData: keepPreviousData,
	});
	const byDay = new Map(calendar.data?.days.map((d) => [d.day, d]));

	// Grille du lundi au dimanche.
	const offset = (month.getDay() + 6) % 7;
	const daysInMonth = new Date(
		month.getFullYear(),
		month.getMonth() + 1,
		0,
	).getDate();
	const cells: (string | null)[] = [
		...Array.from({ length: offset }, () => null),
		...Array.from({ length: daysInMonth }, (_, i) =>
			toDayKey(new Date(month.getFullYear(), month.getMonth(), i + 1)),
		),
	];
	while (cells.length % 7) cells.push(null);
	const weeks = Array.from({ length: cells.length / 7 }, (_, w) =>
		cells.slice(w * 7, w * 7 + 7),
	);

	const today = toDayKey(new Date());
	const isCurrentMonth = monthKey(month) === monthKey(new Date());
	const shift = (n: number) =>
		setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
	const title = month.toLocaleDateString("fr-FR", {
		month: "long",
		year: "numeric",
	});

	const dayHref = (day: string) =>
		`/trades?du=${day}&au=${day}${accountId ? `&compte=${accountId}` : ""}` as Route;

	return (
		<section className={cn(card, "p-4 sm:p-5")}>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="font-semibold first-letter:uppercase">{title}</h2>
					<p className="text-muted-foreground text-sm">
						{calendar.data && calendar.data.tradeCount > 0 ? (
							<>
								Mois&nbsp;:{" "}
								<span
									className={cn(
										"font-mono font-semibold",
										pnlTone(calendar.data.netPnl),
									)}
								>
									{money(calendar.data.netPnl, currency, { signed: true })}
								</span>{" "}
								· {calendar.data.tradeCount} trade
								{calendar.data.tradeCount > 1 ? "s" : ""}
							</>
						) : (
							"Aucun trade clôturé ce mois-ci."
						)}
					</p>
				</div>
				<div className="flex items-center gap-1">
					{!isCurrentMonth && (
						<button
							type="button"
							className={cn(buttonGhost, "h-8")}
							onClick={() => {
								const now = new Date();
								setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
							}}
						>
							Aujourd'hui
						</button>
					)}
					<button
						type="button"
						className={cn(buttonGhost, "size-8 px-0")}
						aria-label="Mois précédent"
						onClick={() => shift(-1)}
					>
						<ChevronLeft className="size-4" />
					</button>
					<button
						type="button"
						className={cn(buttonGhost, "size-8 px-0")}
						aria-label="Mois suivant"
						onClick={() => shift(1)}
					>
						<ChevronRight className="size-4" />
					</button>
				</div>
			</div>

			<div
				className={cn(
					"grid grid-cols-7 gap-1 transition-opacity sm:grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.15fr)] sm:gap-1.5",
					calendar.isPlaceholderData && "opacity-60",
				)}
			>
				{WEEKDAYS.map((d) => (
					<div
						key={d}
						className="text-muted-foreground pb-1 text-center text-[11px] font-semibold"
					>
						{d}
					</div>
				))}
				<div className="text-muted-foreground hidden pb-1 text-center text-[11px] font-semibold sm:block">
					Semaine
				</div>

				{weeks.map((week, w) => {
					const totals = week.reduce(
						(acc, day) => {
							const d = day ? byDay.get(day) : undefined;
							if (d) {
								acc.pnl += d.pnl;
								acc.trades += d.trades;
								if (d.avgScore !== null) {
									acc.scoreSum += d.avgScore * d.scored;
									acc.scored += d.scored;
								}
							}
							return acc;
						},
						{ pnl: 0, trades: 0, scoreSum: 0, scored: 0 },
					);
					const weekScore = totals.scored
						? Math.round(totals.scoreSum / totals.scored)
						: null;
					return (
						<div key={week.find(Boolean) ?? w} className="contents">
							{week.map((day, i) => {
								if (!day)
									return (
										<div
											key={`empty-${w}-${i}`}
											className="aspect-square sm:aspect-auto sm:h-20"
										/>
									);
								const d = byDay.get(day);
								const dayNumber = Number(day.slice(8));
								const content = (
									<>
										<span className="flex items-start justify-between gap-1">
											<span
												className={cn(
													"font-mono text-[11px] font-semibold",
													day === today
														? "bg-primary text-primary-foreground inline-flex size-5 items-center justify-center rounded-full"
														: "text-muted-foreground",
												)}
											>
												{dayNumber}
											</span>
											{d && d.avgScore !== null && (
												<ScoreBadge
													score={d.avgScore}
													className="hidden min-w-0 px-1.5 font-mono text-[10px] sm:inline-flex"
												/>
											)}
										</span>
										{d && (
											<span className="mt-auto block text-right">
												<span
													className={cn(
														"block font-mono text-[11px] leading-tight font-semibold sm:text-[13px]",
														pnlTone(d.pnl),
													)}
												>
													<span className="sm:hidden">
														{money(d.pnl, currency, {
															signed: true,
															compact: true,
														})}
													</span>
													<span className="hidden sm:inline">
														{money(d.pnl, currency, {
															signed: true,
															decimals: 0,
														})}
													</span>
												</span>
												<span className="text-muted-foreground hidden text-[11px] sm:block">
													{d.trades} trade{d.trades > 1 ? "s" : ""}
												</span>
											</span>
										)}
									</>
								);
								const base =
									"flex aspect-square flex-col rounded-lg border p-1 sm:aspect-auto sm:h-20 sm:p-2";
								return d ? (
									<Link
										key={day}
										href={dayHref(day)}
										aria-label={`${dayLabel(day)} : ${money(d.pnl, currency, { signed: true })}, ${d.trades} trade${d.trades > 1 ? "s" : ""}${d.avgScore !== null ? `, score moyen ${d.avgScore}` : ""}. Voir les trades.`}
										className={cn(
											base,
											"hover:ring-primary/30 transition hover:ring-2",
											d.pnl > 0
												? "border-gain-fill/35 bg-gain-fill/15"
												: d.pnl < 0
													? "border-loss-fill/35 bg-loss-fill/15"
													: "border-border bg-muted/60",
										)}
									>
										{content}
									</Link>
								) : (
									<div
										key={day}
										className={cn(base, "border-border/60 bg-background/25")}
									>
										{content}
									</div>
								);
							})}
							<div className="border-border/60 bg-background/40 hidden flex-col justify-center rounded-lg border px-2 text-right sm:flex sm:h-20">
								<span className="text-muted-foreground text-[11px]">
									Semaine {w + 1}
								</span>
								{totals.trades > 0 ? (
									<>
										<span
											className={cn(
												"font-mono text-[13px] font-semibold",
												pnlTone(totals.pnl),
											)}
										>
											{money(totals.pnl, currency, {
												signed: true,
												decimals: 0,
											})}
										</span>
										<span className="text-muted-foreground text-[11px]">
											{totals.trades} trade{totals.trades > 1 ? "s" : ""}
										</span>
										{weekScore !== null && (
											<span
												className={cn(
													"text-[11px] font-semibold",
													scoreTone(weekScore),
												)}
											>
												Score {weekScore}
											</span>
										)}
									</>
								) : (
									<span className="text-muted-foreground text-sm">—</span>
								)}
							</div>
						</div>
					);
				})}
			</div>
		</section>
	);
}
