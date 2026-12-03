"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Table2 } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";

import { dayLabel, money, number, pnlTone } from "@/lib/format";
import type { DashboardStats } from "@/lib/trading";

import { buttonGhost, card } from "../ui";

type Point = DashboardStats["equity"][number];

const PLOT_H = 220;
const AXIS_H = 28;
const PAD_TOP = 16;
const PAD_RIGHT = 12;
const TOOLTIP_W = 184;

/** Graduations « rondes » couvrant [min, max]. */
export function niceTicks(dataMin: number, dataMax: number, count = 4) {
	// Série plate : on ouvre un peu l'échelle autour de la valeur.
	const pad = dataMin === dataMax ? Math.abs(dataMin) || 100 : 0;
	const min = dataMin - pad;
	const max = dataMax + pad;
	const raw = (max - min) / count;
	const power = 10 ** Math.floor(Math.log10(raw));
	const step =
		[1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ??
		10 * power;
	const start = Math.floor(min / step) * step;
	const end = Math.ceil(max / step) * step;
	const ticks: number[] = [];
	for (let v = start; v <= end + step / 2; v += step)
		ticks.push(Math.round(v * 1e6) / 1e6);
	return ticks;
}

/** Largeur du conteneur, suivie en continu (ref « callback » : marche même s'il apparaît plus tard). */
export function useWidth() {
	const [width, setWidth] = useState(0);
	const observer = useRef<ResizeObserver | null>(null);
	const ref = useCallback((el: HTMLDivElement | null) => {
		observer.current?.disconnect();
		if (!el) return;
		setWidth(el.getBoundingClientRect().width);
		observer.current = new ResizeObserver(([entry]) =>
			setWidth(entry?.contentRect.width ?? 0),
		);
		observer.current.observe(el);
	}, []);
	return [ref, width] as const;
}

/**
 * Courbe du résultat cumulé, jour de trading par jour de trading (une seule série :
 * pas de légende, le titre la nomme). Survol et flèches du clavier : réticule + infobulle.
 */
export function EquityChart({
	points,
	currency,
	dimmed,
	className,
}: {
	points: Point[];
	currency: string;
	dimmed?: boolean;
	className?: string;
}) {
	const [ref, width] = useWidth();
	const [active, setActive] = useState<number | null>(null);
	const [showTable, setShowTable] = useState(false);
	const clipId = useId().replace(/:/g, "");

	// Point de départ à 0, puis un point par jour de trading.
	const series = [{ day: "", pnl: 0, cumulative: 0, trades: 0 }, ...points];
	const values = series.map((p) => p.cumulative);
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

	const line = series
		.map(
			(p, i) =>
				`${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.cumulative).toFixed(1)}`,
		)
		.join(" ");
	const area = `${line} L${x(series.length - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;

	// Étiquettes de l'axe des dates : au plus 5, réparties.
	const labelCount = Math.min(points.length, width < 480 ? 3 : 5);
	const xLabels =
		labelCount <= 1
			? points.length
				? [points.length]
				: []
			: Array.from({ length: labelCount }, (_, k) =>
					Math.round(1 + (k * (points.length - 1)) / (labelCount - 1)),
				);

	const last = series[series.length - 1];
	const current = active === null ? null : series[active];

	function onPointer(e: React.PointerEvent<SVGSVGElement>) {
		const rect = e.currentTarget.getBoundingClientRect();
		const px = e.clientX - rect.left;
		const i = Math.round(((px - padLeft) / (plotW || 1)) * (series.length - 1));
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

	// Infobulle à droite du réticule, ou à gauche s'il n'y a pas la place, toujours dans le cadre.
	const crosshairX = current ? x(active ?? 0) : 0;
	const tooltipLeft = Math.max(
		0,
		Math.min(
			width - TOOLTIP_W,
			crosshairX + 12 + TOOLTIP_W <= width
				? crosshairX + 12
				: crosshairX - 12 - TOOLTIP_W,
		),
	);

	return (
		<section className={cn(card, "min-w-0 p-4 sm:p-5", className)}>
			<div className="mb-3 flex items-start justify-between gap-3">
				<div>
					<h2 className="font-semibold">Résultat cumulé</h2>
					<p className="text-muted-foreground text-xs">après frais</p>
				</div>
				{points.length > 0 && (
					<button
						type="button"
						className={cn(buttonGhost, "h-8")}
						aria-pressed={showTable}
						onClick={() => setShowTable((s) => !s)}
					>
						<Table2 className="size-4" />
						{showTable ? "Graphique" : "Tableau"}
					</button>
				)}
			</div>

			{points.length === 0 ? (
				<p className="text-muted-foreground flex h-40 items-center justify-center text-sm">
					Pas encore de trade clôturé sur cette période.
				</p>
			) : showTable ? (
				<div className="max-h-72 overflow-auto">
					<table className="w-full text-sm tabular-nums">
						<thead className="bg-card sticky top-0">
							<tr className="text-muted-foreground border-border border-b text-left text-xs">
								<th className="py-2 font-medium">Jour</th>
								<th className="py-2 text-right font-medium">Trades</th>
								<th className="py-2 text-right font-medium">
									Résultat du jour
								</th>
								<th className="py-2 text-right font-medium">Cumulé</th>
							</tr>
						</thead>
						<tbody>
							{[...points].reverse().map((p) => (
								<tr
									key={p.day}
									className="border-border border-b last:border-0"
								>
									<td className="py-2">{dayLabel(p.day)}</td>
									<td className="py-2 text-right">{number(p.trades)}</td>
									<td className={cn("py-2 text-right", pnlTone(p.pnl))}>
										{money(p.pnl, currency, { signed: true })}
									</td>
									<td className="py-2 text-right font-semibold">
										{money(p.cumulative, currency, { signed: true })}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				<div
					ref={ref}
					className={cn(
						"focus-visible:ring-primary/20 relative rounded-lg transition-opacity outline-none focus-visible:ring-3",
						dimmed && "opacity-60",
					)}
					// biome-ignore lint/a11y/noNoninteractiveTabindex: le graphique se parcourt aux flèches du clavier.
					tabIndex={0}
					role="img"
					aria-label={`Résultat cumulé : ${money(last?.cumulative ?? 0, currency, { signed: true })} sur ${points.length} jours de trading. Flèches gauche et droite pour parcourir les jours.`}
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
							{/* Grille et graduations */}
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

							{/* Vert au-dessus de zéro, rouge en dessous : aire en voile, ligne de 2 px */}
							<defs>
								<clipPath id={`${clipId}-up`}>
									<rect x={0} y={0} width={width} height={y(0)} />
								</clipPath>
								<clipPath id={`${clipId}-down`}>
									<rect x={0} y={y(0)} width={width} height={PLOT_H} />
								</clipPath>
							</defs>
							<path
								d={area}
								className="fade-in fill-gain-fill/15"
								style={{ "--delay": "700ms" } as React.CSSProperties}
								clipPath={`url(#${clipId}-up)`}
							/>
							<path
								d={area}
								className="fade-in fill-loss-fill/15"
								style={{ "--delay": "700ms" } as React.CSSProperties}
								clipPath={`url(#${clipId}-down)`}
							/>
							<path
								d={line}
								pathLength={1}
								fill="none"
								className="draw-line stroke-gain-fill"
								strokeWidth={2}
								strokeLinejoin="round"
								strokeLinecap="round"
								clipPath={`url(#${clipId}-up)`}
							/>
							<path
								d={line}
								pathLength={1}
								fill="none"
								className="draw-line stroke-loss-fill"
								strokeWidth={2}
								strokeLinejoin="round"
								strokeLinecap="round"
								clipPath={`url(#${clipId}-down)`}
							/>

							{/* Dates */}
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

							{/* Point final, ou point survolé avec son réticule */}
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
										cy={y(current.cumulative)}
										r={5}
										className={
											current && current.cumulative < 0
												? "fill-loss-fill stroke-card"
												: "fill-gain-fill stroke-card"
										}
										strokeWidth={2}
									/>
								</>
							) : (
								last && (
									<>
										<circle
											cx={x(series.length - 1)}
											cy={y(last.cumulative)}
											r={4.5}
											className={
												last.cumulative < 0
													? "fill-loss-fill stroke-card"
													: "fill-gain-fill stroke-card"
											}
											strokeWidth={2}
										/>
										{/* Valeur en bout de courbe */}
										<text
											x={x(series.length - 1) - 8}
											y={y(last.cumulative)}
											dy={
												y(last.cumulative) < PAD_TOP + 18 ? "1.4em" : "-0.8em"
											}
											textAnchor="end"
											className="fill-foreground font-mono text-xs font-semibold"
										>
											{money(last.cumulative, currency, { signed: true })}
										</text>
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
							<p className="font-mono text-base font-semibold">
								{money(current.cumulative, currency, { signed: true })}
							</p>
							<p className="text-muted-foreground">
								{current.day
									? `Cumulé au ${dayLabel(current.day)}`
									: "Début de la période"}
							</p>
							{current.day && (
								<p className="border-border mt-1.5 border-t pt-1.5 whitespace-nowrap">
									<span className={cn("font-semibold", pnlTone(current.pnl))}>
										{money(current.pnl, currency, { signed: true })}
									</span>{" "}
									<span className="text-muted-foreground">
										ce jour · {current.trades} trade
										{current.trades > 1 ? "s" : ""}
									</span>
								</p>
							)}
						</div>
					)}
				</div>
			)}
		</section>
	);
}
