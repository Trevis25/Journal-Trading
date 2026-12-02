"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { LogoMark } from "@/components/brand/logo";
import { useCountUp, useInView } from "@/lib/motion";
import { getSource, track } from "@/lib/track";

import { usd } from "./format";

/**
 * Démo animée du produit, en boucle, façon courte vidéo : trois chapitres joués
 * en HTML (net à toutes les tailles, rien à télécharger). Se met en pause hors de
 * l'écran ; avec « mouvement réduit », rien ne défile et on choisit le chapitre.
 * Données d'exemple, signalées comme telles.
 */

const NAV = [
	"Tableau de bord",
	"Journal",
	"Trades",
	"Coût des émotions",
	"Règles",
];

const SCENES = [
	{ label: "Check-in émotionnel", nav: 2, ms: 6500 },
	{ label: "Règles en direct", nav: 4, ms: 6500 },
	{ label: "Bilan chiffré", nav: 0, ms: 7500 },
] as const;

const box = "bg-card border-border rounded-[10px] border p-3";
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as React.CSSProperties;

export function DemoFilm({ className }: { className?: string }) {
	const [film, setFilm] = useState({
		current: 0,
		currentRun: 0,
		previous: null as number | null,
		previousRun: 0,
	});
	const [userPaused, setUserPaused] = useState(false);
	const [ref, inView] = useInView<HTMLDivElement>({
		once: false,
		threshold: 0.2,
	});
	const halted = userPaused || inView === false;

	// Suivi : chaque chapitre vu (une fois par visite), pour savoir jusqu'où la démo est regardée.
	const seen = useRef(new Set<number>());
	useEffect(() => {
		if (!inView || seen.current.has(film.current)) return;
		seen.current.add(film.current);
		track("demo_chapter", { chapter: film.current + 1 }, getSource());
	}, [film.current, inView]);

	function go(index: number) {
		setFilm((f) => ({
			current: index,
			currentRun: f.currentRun + 1,
			previous: f.current === index ? null : f.current,
			previousRun: f.currentRun,
		}));
	}

	// Le chapitre précédent s'efface puis disparaît.
	useEffect(() => {
		if (film.previous === null) return;
		const t = setTimeout(() => setFilm((f) => ({ ...f, previous: null })), 420);
		return () => clearTimeout(t);
	}, [film.previous]);

	return (
		<figure
			ref={ref}
			aria-label="Démo animée du produit"
			className={cn("film mx-auto max-w-5xl", halted && "is-paused", className)}
		>
			<div className="border-input bg-sidebar rounded-2xl border p-2 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] sm:p-2.5">
				<div className="bg-background flex min-h-[340px] overflow-hidden rounded-[10px] sm:min-h-[420px]">
					<div
						aria-hidden="true"
						className="bg-sidebar border-sidebar-border hidden w-44 shrink-0 flex-col gap-1.5 border-r px-3 py-4 sm:flex"
					>
						<div className="mb-3.5 flex items-center gap-2">
							<LogoMark className="size-5" />
							<span className="text-xs font-bold text-white">
								Journal Trading
							</span>
						</div>
						{NAV.map((item, i) => (
							<span
								key={item}
								className={cn(
									"rounded-md px-2 py-1.5 text-xs transition-colors duration-500",
									i === SCENES[film.current].nav
										? "bg-sidebar-accent font-semibold text-white"
										: "text-sidebar-foreground",
								)}
							>
								{item}
							</span>
						))}
					</div>
					<div className="grid min-w-0 flex-1 p-3 *:[grid-area:1/1] sm:p-4">
						{film.previous !== null && (
							<Scene
								key={`${film.previous}-${film.previousRun}`}
								index={film.previous}
								className="scene-out"
								hidden
							/>
						)}
						<Scene
							key={`${film.current}-${film.currentRun}`}
							index={film.current}
							className={film.currentRun ? "scene-in" : undefined}
						/>
					</div>
				</div>
			</div>

			<figcaption className="mt-3 flex items-start gap-3">
				<ol className="grid flex-1 grid-cols-3 gap-2 sm:gap-3">
					{SCENES.map((s, i) => (
						<li key={s.label}>
							<button
								type="button"
								onClick={() => go(i)}
								aria-pressed={i === film.current}
								className="group w-full text-left"
							>
								<span className="bg-border block h-0.5 overflow-hidden rounded-full">
									<span
										key={`${i}-${film.currentRun}`}
										className={cn(
											"bg-primary block h-full",
											i === film.current
												? "film-progress"
												: i > film.current && "scale-x-0",
										)}
										style={
											i === film.current
												? { animationDuration: `${s.ms}ms` }
												: undefined
										}
										onAnimationEnd={(e) => {
											if (
												e.target === e.currentTarget &&
												e.animationName === "film-progress"
											)
												go((film.current + 1) % SCENES.length);
										}}
									/>
								</span>
								<span
									className={cn(
										"mt-1.5 block truncate text-xs font-medium transition-colors",
										i === film.current
											? "text-foreground"
											: "text-muted-foreground group-hover:text-foreground",
									)}
								>
									<span className="font-mono">{i + 1}</span> {s.label}
								</span>
							</button>
						</li>
					))}
				</ol>
				<button
					type="button"
					onClick={() => setUserPaused((p) => !p)}
					aria-label={userPaused ? "Lire la démo" : "Mettre la démo en pause"}
					className="text-muted-foreground hover:text-foreground hover:bg-accent -mt-1 flex size-7 shrink-0 items-center justify-center rounded-md transition"
				>
					{userPaused ? (
						<Play className="size-3.5" />
					) : (
						<Pause className="size-3.5" />
					)}
				</button>
			</figcaption>
			<p className="text-muted-foreground mt-1 text-center text-xs">
				Démo · données d'exemple
			</p>
		</figure>
	);
}

function Scene({
	index,
	className,
	hidden,
}: {
	index: number;
	className?: string;
	hidden?: boolean;
}) {
	return (
		<div
			aria-hidden={hidden || undefined}
			className={cn("min-w-0", hidden && "pointer-events-none", className)}
		>
			{index === 0 ? (
				<CheckinScene />
			) : index === 1 ? (
				<RulesScene />
			) : (
				<ReviewScene />
			)}
		</div>
	);
}

const EMOTIONS = [
	"Calme",
	"Confiant",
	"Neutre",
	"Ennui",
	"Peur",
	"Euphorie",
	"FOMO",
	"Revanche",
];

/** 1. Avant le trade : l'émotion en un clic, et ce qu'elle a déjà coûté. */
function CheckinScene() {
	return (
		<div className="flex h-full flex-col gap-2.5 sm:gap-3">
			<div className="flex items-center justify-between gap-2 text-xs">
				<span className="font-semibold">Nouveau trade</span>
				<span className="text-muted-foreground font-mono">
					NAS100 · Short · 10:12
				</span>
			</div>
			<div className={cn(box, "sm:p-4")}>
				<p className="text-sm font-semibold">Avant d'entrer, tu te sens…</p>
				<div className="mt-2.5 flex flex-wrap gap-1.5">
					{EMOTIONS.map((e, i) => (
						<span
							key={e}
							className="word-in"
							style={{ "--i": i } as React.CSSProperties}
						>
							<span
								className={cn(
									"block rounded-full border px-2.5 py-1 text-xs font-semibold",
									e === "Revanche"
										? "chip-pick border-loss-fill bg-loss-fill/20 text-white"
										: "border-input text-foreground/70",
								)}
								style={e === "Revanche" ? delay(1500) : undefined}
							>
								{e}
							</span>
						</span>
					))}
				</div>
			</div>
			<div
				className="rise-in border-loss-fill/40 bg-loss-fill/10 rounded-[10px] border p-3"
				style={delay(2200)}
			>
				<p className="text-loss text-sm font-bold">Revanche détectée</p>
				<p className="text-foreground/75 mt-0.5 text-xs leading-relaxed">
					Tes 6 derniers trades pris pour te refaire ont coûté{" "}
					<span className="text-loss font-mono font-semibold">
						{usd(-1073)}
					</span>
					. Ta règle : 15 minutes de pause.
				</p>
			</div>
			<div className={cn(box, "rise-in")} style={delay(3000)}>
				<div className="flex items-baseline justify-between gap-2">
					<span className="text-muted-foreground text-xs">
						Score de ce trade
					</span>
					<span className="text-loss font-mono text-xl font-semibold">
						38
						<span className="text-muted-foreground text-xs"> / 100</span>
					</span>
				</div>
				<div className="bg-primary/15 mt-2 h-1.5 overflow-hidden rounded-full">
					<div
						className="grow-x bg-loss-fill h-full w-[38%] rounded-full"
						style={delay(3200)}
					/>
				</div>
			</div>
		</div>
	);
}

/** 2. Pendant la séance : les règles arrêtent la série avant le trade de trop. */
function RulesScene() {
	const rows = [
		{ time: "09:42", side: "Long", pnl: -180, at: 200 },
		{ time: "10:05", side: "Short", pnl: -240, at: 900 },
	];
	return (
		<div className="flex h-full flex-col gap-2.5 sm:gap-3">
			<div className="flex items-center justify-between gap-2 text-xs">
				<span className="font-semibold">Séance du jour</span>
				<span className="text-gain inline-flex items-center gap-1.5 font-medium">
					<span className="pulse-dot bg-gain-fill size-1.5 rounded-full" />
					En direct
				</span>
			</div>
			<div className={cn(box, "space-y-1.5 py-2")}>
				{rows.map((r) => (
					<div
						key={r.time}
						className="rise-in flex items-center justify-between gap-2 text-xs"
						style={delay(r.at)}
					>
						<span className="text-muted-foreground font-mono">{r.time}</span>
						<span className="flex-1 font-mono font-semibold">NAS100</span>
						<span className="text-muted-foreground">{r.side}</span>
						<span className="text-loss w-20 text-right font-mono font-semibold">
							{usd(r.pnl)}
						</span>
					</div>
				))}
			</div>
			<div
				className="rise-in border-loss-fill/50 bg-loss-fill/10 rounded-[10px] border p-3"
				style={delay(1700)}
			>
				<p className="text-loss text-sm font-bold">Stop pour aujourd'hui</p>
				<p className="text-foreground/75 mt-0.5 text-xs">
					2 pertes d'affilée : ta règle dit d'arrêter.
				</p>
			</div>
			<div className={cn(box, "rise-in")} style={delay(2500)}>
				<div className="flex items-baseline justify-between gap-2 text-xs">
					<span className="text-muted-foreground">Perte du jour</span>
					<span className="font-mono font-semibold">
						<span className="text-loss">{usd(-420)}</span>
						<span className="text-muted-foreground"> / limite 500 $</span>
					</span>
				</div>
				<div className="bg-border mt-2 h-1.5 overflow-hidden rounded-full">
					<div
						className="grow-x bg-loss-fill h-full w-[84%] rounded-full"
						style={delay(2700)}
					/>
				</div>
			</div>
		</div>
	);
}

// Résultat cumulé d'exemple (y en pixels : 152 = zéro).
const CURVE = [
	152, 144, 170, 180, 158, 152, 162, 134, 120, 141, 129, 112, 119, 94, 84, 90,
	70, 52, 65, 54, 31, 39, 25, 13, 8,
];
const W = 600;
const H = 200;
const ZERO = 152;
const line = CURVE.map(
	(v, i) => `${i ? "L" : "M"}${(i * W) / (CURVE.length - 1)} ${v}`,
).join(" ");
const area = `${line} L${W} ${ZERO} L0 ${ZERO} Z`;

function Counter({
	to,
	format,
	at = 0,
}: {
	to: number;
	format: (v: number) => string;
	at?: number;
}) {
	const v = useCountUp(to, true, { delay: at });
	return <>{format(Math.round(v))}</>;
}

/** 3. Le bilan : ce que les émotions ont coûté, en clair. */
function ReviewScene() {
	const kpis = [
		{
			label: "Résultat net",
			to: 3449,
			format: (v: number) => usd(v),
			tone: "text-gain",
		},
		{ label: "Score moyen", to: 73, format: String, unit: "/ 100" },
		{ label: "Taux de réussite", to: 57, format: (v: number) => `${v} %` },
		{
			label: "Coût des émotions",
			to: -450,
			format: (v: number) => usd(v),
			tone: "text-loss",
			highlight: true,
		},
	];
	return (
		<div className="flex h-full flex-col gap-2.5">
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{kpis.map((k, i) => (
					<div
						key={k.label}
						className={cn(
							"rise-in bg-card border-border rounded-[10px] border px-3 py-2.5",
							k.highlight && "border-loss-fill/50",
						)}
						style={{ "--i": i } as React.CSSProperties}
					>
						<p className="text-muted-foreground truncate text-[11px]">
							{k.label}
						</p>
						<p
							className={cn(
								"mt-1 font-mono text-base font-semibold sm:text-lg",
								k.tone,
							)}
						>
							<Counter to={k.to} format={k.format} at={i * 70} />
							{k.unit && (
								<span className="text-muted-foreground text-[11px] font-medium">
									{" "}
									{k.unit}
								</span>
							)}
						</p>
					</div>
				))}
			</div>
			<div className={cn(box, "rise-in flex-1")} style={delay(250)}>
				<p className="mb-1.5 text-xs font-semibold">Résultat cumulé</p>
				<svg
					viewBox={`0 0 ${W} ${H}`}
					className="block h-auto w-full"
					role="img"
					aria-label="Exemple de courbe de résultat cumulé : un creux sous zéro, puis une hausse régulière"
				>
					<defs>
						<clipPath id="film-above">
							<rect x={0} y={0} width={W} height={ZERO} />
						</clipPath>
						<clipPath id="film-below">
							<rect x={0} y={ZERO} width={W} height={H - ZERO} />
						</clipPath>
					</defs>
					<line
						x1={0}
						x2={W}
						y1={ZERO}
						y2={ZERO}
						strokeWidth={1}
						className="stroke-muted-foreground/40"
					/>
					<g clipPath="url(#film-above)">
						<path
							d={area}
							className="fade-in fill-gain-fill/15"
							style={delay(900)}
						/>
						<path
							d={line}
							pathLength={1}
							fill="none"
							strokeWidth={2}
							strokeLinejoin="round"
							className="draw-line stroke-gain-fill"
						/>
					</g>
					<g clipPath="url(#film-below)">
						<path
							d={area}
							className="fade-in fill-loss-fill/15"
							style={delay(900)}
						/>
						<path
							d={line}
							pathLength={1}
							fill="none"
							strokeWidth={2}
							strokeLinejoin="round"
							className="draw-line stroke-loss-fill"
						/>
					</g>
				</svg>
			</div>
		</div>
	);
}
