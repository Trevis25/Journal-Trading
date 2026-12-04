"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Check, X } from "lucide-react";

import { useInView } from "@/lib/motion";

import { usd } from "./format";

/**
 * Cartes d'exemple des sections Analyses, Revue de la semaine, Stratégies et
 * Prop firm (données fictives). Les textes reprennent ceux de l'app.
 * Rendu serveur : état final ; dans le navigateur, l'animation part à l'arrivée à l'écran.
 */

const card = "bg-card border-border relative rounded-2xl border p-5 sm:p-6";
const caption = "text-muted-foreground text-[13px]";

// --- Analyses : « Et si… » ---------------------------------------------------

// 13 trades d'exemple ; les pertes marquées R sont des trades de revanche.
// Réel : +1 140 $. Sans les 3 trades de revanche (−1 240 $) : +2 380 $.
const TRADES = [
	{ pnl: 260 },
	{ pnl: -120 },
	{ pnl: 310 },
	{ pnl: -380, revenge: true },
	{ pnl: 240 },
	{ pnl: -410, revenge: true },
	{ pnl: 330 },
	{ pnl: 180 },
	{ pnl: -450, revenge: true },
	{ pnl: 390 },
	{ pnl: -90 },
	{ pnl: 420 },
	{ pnl: 460 },
];
const cumul = (skipRevenge: boolean) =>
	TRADES.reduce(
		(acc, t) => {
			const last = acc.at(-1) ?? 0;
			acc.push(last + (skipRevenge && t.revenge ? 0 : t.pnl));
			return acc;
		},
		[0],
	);
const REAL = cumul(false);
const WHAT_IF = cumul(true);
const W = 520;
const H = 190;
const LOW = -300;
const HIGH = 2500;
// Les courbes s'arrêtent avant la marge de droite, réservée aux montants de l'axe.
const PLOT_W = W - 72;
const px = (i: number) => (i * PLOT_W) / TRADES.length;
const py = (v: number) => 12 + ((HIGH - v) / (HIGH - LOW)) * (H - 24);
const line = (ys: number[]) =>
	ys
		.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(v).toFixed(1)}`)
		.join(" ");

const PATTERNS = [
	{
		title: "Après 2 pertes d'affilée, tu perds pied",
		detail: "Ton taux de réussite tombe à 23 % sur le trade suivant.",
	},
	{
		title: "Entre 15 h et 16 h, tu perds",
		detail: "Ce créneau te coûte 640 $ sur le mois.",
	},
];

export function WhatIfCard({ className }: { className?: string }) {
	const [ref, inView] = useInView<HTMLDivElement>();
	const waiting = inView === false;
	const drawn = (delay: number) =>
		({
			strokeDasharray: 1,
			strokeDashoffset: waiting ? 1 : 0,
			animationDelay: `${delay}ms`,
		}) as React.CSSProperties;

	return (
		<div ref={ref} className={cn(card, className)}>
			<p className={caption}>
				Et si… tu n'avais pas pris tes trades de revanche · exemple
			</p>
			<svg
				viewBox={`0 0 ${W} ${H}`}
				className="mt-4 h-auto w-full overflow-visible"
				role="img"
				aria-label="Exemple : ta courbe réelle finit à +1 140 $. Sans tes 3 trades de revanche, elle finirait à +2 380 $."
			>
				{[0, 1000, 2000].map((v) => (
					<g key={v}>
						<line
							x1={0}
							x2={PLOT_W + 8}
							y1={py(v)}
							y2={py(v)}
							className="stroke-border"
							strokeDasharray={v === 0 ? undefined : "3 5"}
						/>
						<text
							x={W}
							y={py(v) + 4}
							textAnchor="end"
							className="fill-muted-foreground font-mono text-[11px] max-sm:text-[16px]"
						>
							{v === 0 ? "0 $" : `${v / 1000} 000 $`}
						</text>
					</g>
				))}
				<path
					d={line(WHAT_IF)}
					pathLength={1}
					fill="none"
					className={cn("stroke-gain-fill", inView && "draw-line")}
					strokeWidth={2}
					strokeLinejoin="round"
					strokeOpacity={0.85}
					style={drawn(500)}
				/>
				<path
					d={line(REAL)}
					pathLength={1}
					fill="none"
					className={cn("stroke-primary", inView && "draw-line")}
					strokeWidth={2.5}
					strokeLinejoin="round"
					style={drawn(0)}
				/>
				{TRADES.map((t, i) =>
					t.revenge ? (
						<circle
							key={px(i + 1)}
							cx={px(i + 1)}
							cy={py(REAL[i + 1] ?? 0)}
							r={5}
							className={cn(
								"fill-loss-fill stroke-card",
								inView && "fade-in",
								waiting && "opacity-0",
							)}
							strokeWidth={2}
							style={{ "--delay": "1500ms" } as React.CSSProperties}
						/>
					) : null,
				)}
			</svg>
			<ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
				<li className="flex items-center gap-2">
					<span className="bg-primary h-[3px] w-4 rounded-full" />
					Réel
					<strong className="font-mono">{usd(1140)}</strong>
				</li>
				<li className="flex items-center gap-2">
					<span className="bg-gain-fill h-[3px] w-4 rounded-full" />
					Sans tes trades de revanche
					<strong className="text-gain font-mono">{usd(2380)}</strong>
				</li>
				<li className="text-muted-foreground flex items-center gap-2">
					<span className="bg-loss-fill size-2.5 rounded-full" />
					Trade de revanche
				</li>
			</ul>
			<ul className="mt-5 space-y-2.5">
				{PATTERNS.map((p, i) => (
					<li
						key={p.title}
						className="reveal bg-sidebar border-border rounded-xl border px-4 py-3"
						style={{ "--i": i } as React.CSSProperties}
					>
						<p className="flex items-center gap-2 text-[15px] font-semibold text-white">
							<span className="pulse-dot bg-loss-fill size-1.5 shrink-0 rounded-full" />
							{p.title}
						</p>
						<p className="text-foreground/70 mt-1 text-[13px]">{p.detail}</p>
					</li>
				))}
			</ul>
		</div>
	);
}

// --- Revue de la semaine -----------------------------------------------------

export function WeekReviewCard({ className }: { className?: string }) {
	return (
		<div className={cn(card, "flex flex-col gap-3.5", className)}>
			<p className={caption}>Revue de la semaine · exemple</p>
			<div className="grid grid-cols-2 gap-3">
				<div className="bg-sidebar border-border rounded-xl border p-4">
					<p className={caption}>Ta note</p>
					<p className="mt-1 font-mono text-3xl font-bold text-white">
						7<span className="text-muted-foreground text-lg">/10</span>
					</p>
				</div>
				<div className="bg-sidebar border-border rounded-xl border p-4">
					<p className={caption}>Ton score moyen</p>
					<p className="mt-1 font-mono text-3xl font-bold text-amber-400">
						54<span className="text-muted-foreground text-lg">/100</span>
					</p>
				</div>
			</div>
			<p className="text-foreground/80 text-[15px]">
				Tu te juges plus discipliné que tes trades ne le montrent.
			</p>
			<div className="reveal border-loss-fill/40 bg-loss-fill/10 rounded-xl border px-4 py-3">
				<p className="text-loss text-[13px] font-bold">Piège de la semaine</p>
				<p className="mt-1 text-[15px]">
					Sans tes trades de revanche, ta semaine finissait à{" "}
					<strong className="text-gain font-mono">{usd(640)}</strong> au lieu de{" "}
					<strong className="text-loss font-mono">{usd(-220)}</strong>.
				</p>
			</div>
			<div
				className="reveal bg-sidebar border-border flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border px-4 py-3"
				style={{ "--i": 1 } as React.CSSProperties}
			>
				<div>
					<p className={caption}>Objectif de la semaine</p>
					<p className="mt-0.5 text-[15px]">
						Après une perte, 15 minutes de pause avant le trade suivant
					</p>
				</div>
				<span className="bg-gain-fill/15 text-gain inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold">
					<Check className="size-3.5" aria-hidden="true" />
					Tenu
				</span>
			</div>
		</div>
	);
}

// --- Stratégies --------------------------------------------------------------

const RULES = [
	{ text: "Tendance de fond dans le sens du trade", ok: true },
	{ text: "Stop sous le dernier creux", ok: true },
	{ text: "Attendre la clôture de la bougie", ok: false },
];

export function StrategyVisual({ className }: { className?: string }) {
	return (
		<div className={cn(card, "p-4 sm:p-5", className)} aria-hidden="true">
			<div className="flex items-center justify-between gap-3">
				<p className="text-[15px] font-bold text-white">Cassure d'ouverture</p>
				<span className="text-muted-foreground text-xs">
					Stratégie · exemple
				</span>
			</div>
			<ul className="mt-3 space-y-2">
				{RULES.map((r, i) => (
					<li
						key={r.text}
						className={cn(
							"reveal flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px]",
							r.ok
								? "border-border bg-sidebar"
								: "border-loss-fill/40 bg-loss-fill/10",
						)}
						style={{ "--i": i } as React.CSSProperties}
					>
						<span
							className={cn(
								"grid size-5 shrink-0 place-items-center rounded-md",
								r.ok
									? "bg-gain-fill/20 text-gain"
									: "bg-loss-fill/20 text-loss",
							)}
						>
							{r.ok ? (
								<Check className="size-3.5" />
							) : (
								<X className="size-3.5" />
							)}
						</span>
						<span className={r.ok ? "" : "text-foreground"}>{r.text}</span>
					</li>
				))}
			</ul>
			<div className="border-border mt-3 flex items-baseline justify-between gap-3 border-t pt-3 text-[13px]">
				<span className="text-foreground/70">Quand tu sautes une règle</span>
				<span className="text-loss font-mono font-bold">{usd(-380)}</span>
			</div>
			<div className="mt-1 flex items-baseline justify-between gap-3 text-[13px]">
				<span className="text-foreground/70">Quand tu les suis toutes</span>
				<span className="text-gain font-mono font-bold">{usd(1520)}</span>
			</div>
		</div>
	);
}

// --- Prop firm ---------------------------------------------------------------

const LIMITS = [
	{ label: "Perte max du jour", pct: 72, amounts: "360 / 500", tone: "warn" },
	{
		label: "Perte max du compte",
		pct: 38,
		amounts: "760 / 2\u00a0000",
		tone: "muted",
	},
	{
		label: "Objectif de profit",
		pct: 45,
		amounts: "1\u00a0350 / 3\u00a0000",
		tone: "gain",
	},
] as const;

export function PropFirmVisual({ className }: { className?: string }) {
	const [ref, inView] = useInView<HTMLDivElement>();
	const waiting = inView === false;
	return (
		<div
			ref={ref}
			className={cn(card, "p-4 sm:p-5", className)}
			aria-hidden="true"
		>
			<div className="flex items-center justify-between gap-3">
				<p className="text-[15px] font-bold text-white">Challenge 50K</p>
				<span className="text-muted-foreground text-xs">
					Prop firm · exemple
				</span>
			</div>
			<div className="mt-3 space-y-3">
				{LIMITS.map((l, i) => {
					const pct = l.pct;
					return (
						<div key={l.label} className="text-[13px]">
							<div className="flex items-baseline justify-between gap-3">
								<span className="text-foreground/80">{l.label}</span>
								<span className="font-mono whitespace-nowrap">
									<span
										className={cn(
											"font-semibold",
											l.tone === "warn" && "text-amber-400",
											l.tone === "gain" && "text-gain",
										)}
									>
										{pct}&nbsp;%
									</span>
									<span className="text-muted-foreground hidden lg:inline">
										{" "}
										· {l.amounts}&nbsp;$
									</span>
								</span>
							</div>
							<div className="bg-input/60 mt-1.5 h-2 overflow-hidden rounded-full">
								<div
									className={cn(
										"h-full rounded-full",
										l.tone === "warn" && "bg-amber-500",
										l.tone === "muted" && "bg-foreground/35",
										l.tone === "gain" && "bg-gain-fill",
										inView && "grow-x",
										waiting && "scale-x-0",
									)}
									style={
										{
											width: `${pct}%`,
											"--i": i,
											"--delay": "150ms",
										} as React.CSSProperties
									}
								/>
							</div>
						</div>
					);
				})}
			</div>
			<p
				className={cn(
					"mt-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[13px]",
					inView && "rise-in",
					waiting && "opacity-0",
				)}
				style={{ "--delay": "900ms" } as React.CSSProperties}
			>
				<span className="pulse-dot mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
				Il te reste 140&nbsp;$ avant la perte max du jour.
			</p>
		</div>
	);
}
