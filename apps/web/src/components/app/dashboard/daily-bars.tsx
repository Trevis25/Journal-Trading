"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useState } from "react";

import { dayLabel, money } from "@/lib/format";
import type { DashboardStats } from "@/lib/trading";

import { card } from "../ui";
import { useWidth } from "./equity-chart";

type Point = DashboardStats["equity"][number];

const PLOT_H = 220;
const AXIS_H = 28;
const PAD_TOP = 10;
const PAD_RIGHT = 8;
const TOOLTIP_W = 168;

/** Résultat net de chaque jour de trading : barres vertes (gain) ou rouges (perte). */
export function DailyBars({
	points,
	currency,
	className,
}: {
	points: Point[];
	currency: string;
	className?: string;
}) {
	const [ref, width] = useWidth();
	const [active, setActive] = useState<number | null>(null);

	const winDays = points.filter((p) => p.pnl > 0).length;
	const rawMax = Math.max(1, ...points.map((p) => Math.abs(p.pnl)));
	const magnitude = 10 ** Math.floor(Math.log10(rawMax));
	const maxAbs = Math.ceil(rawMax / magnitude) * magnitude;
	const compact = maxAbs >= 10_000;
	const tick = (v: number) =>
		v === 0 ? "0" : money(v, currency, { signed: true, compact, decimals: 0 });
	const ticks = [maxAbs, maxAbs / 2, 0, -maxAbs / 2, -maxAbs];
	const padLeft = Math.max(...ticks.map((t) => tick(t).length)) * 7 + 12;

	const mid = PAD_TOP + (PLOT_H - PAD_TOP) / 2;
	const span = (PLOT_H - PAD_TOP) / 2;
	const y = (v: number) => mid - (v / maxAbs) * span;
	const plotW = Math.max(0, width - padLeft - PAD_RIGHT);
	const slot = plotW / Math.max(points.length, 1);
	const barW = Math.max(2, Math.min(22, slot * 0.62));
	const cx = (i: number) => padLeft + i * slot + slot / 2;

	const labelCount = Math.min(points.length, width < 480 ? 3 : 5);
	const labelIdx =
		labelCount <= 1
			? points.length
				? [0]
				: []
			: Array.from({ length: labelCount }, (_, k) =>
					Math.round((k * (points.length - 1)) / (labelCount - 1)),
				);

	const current = active === null ? null : points[active];
	const tooltipLeft =
		active === null
			? 0
			: Math.min(width - TOOLTIP_W, Math.max(0, cx(active) - TOOLTIP_W / 2));

	function onPointer(e: React.PointerEvent<SVGSVGElement>) {
		const rect = e.currentTarget.getBoundingClientRect();
		const i = Math.floor((e.clientX - rect.left - padLeft) / (slot || 1));
		setActive(i >= 0 && i < points.length ? i : null);
	}

	function onKey(e: React.KeyboardEvent) {
		if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
		e.preventDefault();
		const delta = e.key === "ArrowRight" ? 1 : -1;
		setActive((a) =>
			Math.min(
				points.length - 1,
				Math.max(0, a === null ? points.length - 1 : a + delta),
			),
		);
	}

	return (
		<section className={cn(card, "min-w-0 p-4 sm:p-5", className)}>
			<div className="mb-3 flex items-baseline justify-between gap-2">
				<h2 className="font-semibold">Résultat par jour</h2>
				<span className="text-muted-foreground text-xs">
					<span className="font-mono">
						{winDays} / {points.length}
					</span>{" "}
					jours gagnants
				</span>
			</div>
			{points.length === 0 ? (
				<p className="text-muted-foreground flex h-40 items-center justify-center text-sm">
					Pas encore de trade clôturé sur cette période.
				</p>
			) : (
				<div
					ref={ref}
					className="focus-visible:ring-primary/20 relative rounded-lg outline-none focus-visible:ring-3"
					// biome-ignore lint/a11y/noNoninteractiveTabindex: le graphique se parcourt aux flèches du clavier.
					tabIndex={0}
					role="img"
					aria-label={`Résultat net de chaque jour de trading : ${winDays} jours gagnants sur ${points.length}. Flèches gauche et droite pour parcourir les jours.`}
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
							{ticks.map((v) => (
								<g key={v}>
									<line
										x1={padLeft}
										x2={width - PAD_RIGHT}
										y1={y(v)}
										y2={y(v)}
										strokeWidth={1}
										className={
											v === 0 ? "stroke-muted-foreground/40" : "stroke-border"
										}
									/>
									<text
										x={padLeft - 8}
										y={y(v) + 4}
										textAnchor="end"
										className="fill-muted-foreground font-mono text-[11px]"
									>
										{tick(v)}
									</text>
								</g>
							))}
							{active !== null && (
								<rect
									x={padLeft + active * slot}
									y={PAD_TOP}
									width={slot}
									height={PLOT_H - PAD_TOP}
									rx={4}
									className="fill-foreground/5"
								/>
							)}
							{points.map((p, i) => (
								<rect
									key={p.day}
									x={cx(i) - barW / 2}
									y={p.pnl >= 0 ? y(p.pnl) : y(0)}
									width={barW}
									height={Math.max(1, Math.abs(y(p.pnl) - y(0)))}
									rx={Math.min(3, barW / 2)}
									className={cn(
										"grow-y",
										p.pnl >= 0
											? "fill-gain-fill"
											: "grow-y-down fill-loss-fill",
										active !== null && active !== i && "opacity-50",
									)}
									style={{ "--i": i } as React.CSSProperties}
								/>
							))}
							{labelIdx.map((i, k) => {
								const p = points[i];
								if (!p) return null;
								return (
									<text
										key={p.day}
										x={cx(i)}
										y={PLOT_H + AXIS_H - 8}
										textAnchor={
											labelIdx.length === 1
												? "middle"
												: k === 0
													? "start"
													: k === labelIdx.length - 1
														? "end"
														: "middle"
										}
										className="fill-muted-foreground font-mono text-[11px]"
									>
										{dayLabel(p.day, false)}
									</text>
								);
							})}
						</svg>
					)}

					{current && (
						<div
							className="bg-popover text-popover-foreground border-border pointer-events-none absolute top-0 z-10 rounded-xl border px-3 py-2 text-xs shadow-lg"
							style={{ left: tooltipLeft, width: TOOLTIP_W }}
						>
							<p
								className={cn(
									"font-mono text-base font-semibold",
									current.pnl >= 0 ? "text-gain" : "text-loss",
								)}
							>
								{money(current.pnl, currency, { signed: true })}
							</p>
							<p className="text-muted-foreground">
								{dayLabel(current.day)} · {current.trades} trade
								{current.trades > 1 ? "s" : ""}
							</p>
						</div>
					)}
				</div>
			)}
		</section>
	);
}
