"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import {
	Activity,
	CalendarCheck,
	Crosshair,
	HardDriveDownload,
	LayoutDashboard,
	Lightbulb,
	List,
	NotebookPen,
	Pause,
	Play,
	ShieldCheck,
	Upload,
	Wallet,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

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

// Même menu que l'app (components/header.tsx) : à garder identique si on le change.
const NAV = [
	{ label: "Tableau de bord", icon: LayoutDashboard },
	{ label: "Journal", icon: NotebookPen },
	{ label: "Revue de la semaine", icon: CalendarCheck },
	{ label: "Trades", icon: List },
	{ label: "Stratégies", icon: Crosshair },
	{ label: "Coût des émotions", icon: Activity },
	{ label: "Analyses", icon: Lightbulb },
	{ label: "Règles", icon: ShieldCheck },
	{ label: "Comptes", icon: Wallet },
	{ label: "Importer", icon: Upload },
	{ label: "Mes données", icon: HardDriveDownload },
] as const;

type NavLabel = (typeof NAV)[number]["label"];

// « short » : libellé affiché sous la démo sur téléphone, où 5 chapitres tiennent à peine.
const SCENES: readonly {
	label: string;
	short: string;
	nav: NavLabel;
	ms: number;
}[] = [
	{ label: "Check-in émotionnel", short: "Check-in", nav: "Trades", ms: 6500 },
	{ label: "Règles en direct", short: "Règles", nav: "Règles", ms: 6500 },
	{ label: "Analyses", short: "Analyses", nav: "Analyses", ms: 7500 },
	{
		label: "Revue de la semaine",
		short: "Revue",
		nav: "Revue de la semaine",
		ms: 8000,
	},
	{
		label: "Bilan chiffré",
		short: "Bilan",
		nav: "Tableau de bord",
		ms: 7500,
	},
];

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
						className="bg-sidebar border-sidebar-border hidden w-48 shrink-0 flex-col gap-0.5 border-r px-3 py-4 sm:flex"
					>
						<div className="mb-3.5 flex items-center gap-2">
							<LogoMark className="size-5" />
							<span className="text-xs font-bold text-white">
								Journal Trading
							</span>
						</div>
						{NAV.map((item) => (
							<span
								key={item.label}
								className={cn(
									"flex items-center gap-2 rounded-md px-2 py-1.5 text-xs whitespace-nowrap transition-colors duration-500",
									item.label === SCENES[film.current]?.nav
										? "bg-sidebar-accent font-semibold text-white"
										: "text-sidebar-foreground",
								)}
							>
								<item.icon className="size-3.5 shrink-0" />
								{item.label}
							</span>
						))}
					</div>
					<div className="grid min-w-0 flex-1 p-3 *:[grid-area:1/1] sm:p-4">
						{/* Copies invisibles de chaque chapitre : la démo garde la hauteur du plus
						    haut et la page ne bouge pas quand les chapitres changent. */}
						{SCENES.map((s, i) => (
							<Scene
								key={`taille-${s.label}`}
								index={i}
								className="invisible"
								hidden
							/>
						))}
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
				<ol className="grid flex-1 grid-cols-5 gap-2 sm:gap-3">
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
									<span className="sm:hidden">{s.short}</span>
									<span className="hidden sm:inline">
										<span className="font-mono">{i + 1}</span> {s.label}
									</span>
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
			) : index === 2 ? (
				<AnalysesScene />
			) : index === 3 ? (
				<WeekScene />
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

// Mêmes formulations que les schémas de l'app (packages/api/src/insights.ts).
const PATTERNS = [
	{
		good: false,
		title: "Après 2 pertes d'affilée, tu perds pied",
		detail:
			"Le trade suivant ne gagne que 23\u00a0% du temps (58\u00a0% d'habitude) : −860\u00a0$ sur 9 trades.",
	},
	{
		good: false,
		title: "Tu augmentes ta taille après une perte",
		detail:
			"En moyenne +40\u00a0% sur le trade suivant (7 fois). Ces trades plus gros : −610\u00a0$.",
	},
	{
		good: true,
		title: "Ton meilleur créneau : 9\u00a0h – 10\u00a0h",
		detail: "68\u00a0% de réussite et +1\u00a0210\u00a0$ sur 19 trades.",
	},
];

/** 3. Après coup : les schémas qui se répètent, et ce que ça change de les éviter. */
function AnalysesScene() {
	// Réel +1 140 $ ; sans les 9 trades qui suivent 2 pertes (−860 $) : +2 000 $.
	const bars = [
		{ label: "Réel", to: 1140, width: "57%", tone: "bg-primary", at: 2900 },
		{
			label: "Et si… tu t'arrêtais après 2 pertes",
			to: 2000,
			width: "100%",
			tone: "bg-gain-fill",
			at: 3200,
		},
	];
	return (
		<div className="flex h-full flex-col gap-2.5">
			<div className="flex items-center justify-between gap-2 text-xs">
				<span className="font-semibold">Schémas détectés</span>
				<span className="text-muted-foreground font-mono">
					30 derniers jours
				</span>
			</div>
			{PATTERNS.map((p, i) => (
				<div
					key={p.title}
					className={cn(box, "rise-in py-2.5")}
					style={delay(250 + i * 650)}
				>
					<p className="flex items-center gap-2 text-sm font-semibold">
						<span
							className={cn(
								"size-1.5 shrink-0 rounded-full",
								p.good ? "bg-gain-fill" : "pulse-dot bg-loss-fill",
							)}
						/>
						{p.title}
					</p>
					<p className="text-foreground/70 mt-0.5 text-xs leading-relaxed">
						{p.detail}
					</p>
				</div>
			))}
			<div className={cn(box, "rise-in space-y-2")} style={delay(2600)}>
				{bars.map((b) => (
					<div key={b.label} className="text-xs">
						<div className="flex items-baseline justify-between gap-2">
							<span className="text-foreground/80 truncate">{b.label}</span>
							<span
								className={cn(
									"font-mono font-semibold",
									b.to === 2000 && "text-gain",
								)}
							>
								<Counter to={b.to} format={usd} at={b.at} />
							</span>
						</div>
						<div className="bg-border mt-1 h-1.5 overflow-hidden rounded-full">
							<div
								className={cn("grow-x h-full rounded-full", b.tone)}
								style={{ width: b.width, ...delay(b.at) }}
							/>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

/** 4. La revue de la semaine : la note d'abord, puis la comparaison avec les trades. */
function WeekScene() {
	return (
		<div className="flex h-full flex-col gap-2.5">
			<div className="flex items-center justify-between gap-2 text-xs">
				<span className="font-semibold">Revue de la semaine</span>
				<span className="text-muted-foreground">
					Avant de voir tes chiffres
				</span>
			</div>
			<div className={box}>
				<p className="text-sm font-semibold">
					Ta discipline cette semaine, sur 10 ?
				</p>
				<div className="mt-2.5 flex items-center gap-1">
					{Array.from({ length: 10 }, (_, i) => (
						<span
							key={i}
							className="bg-border relative h-2.5 flex-1 overflow-hidden rounded-sm"
						>
							{i < 7 && (
								<span
									className="fade-in bg-primary absolute inset-0"
									style={delay(300 + i * 110)}
								/>
							)}
						</span>
					))}
					<span
						className="fade-in ml-2 font-mono text-base font-semibold"
						style={delay(1100)}
					>
						7<span className="text-muted-foreground text-xs">/10</span>
					</span>
				</div>
			</div>
			<div
				className={cn(box, "rise-in flex items-center justify-between gap-3")}
				style={delay(1700)}
			>
				<p className="text-foreground/80 text-xs leading-relaxed">
					Ton score moyen :{" "}
					<span className="font-mono font-semibold text-amber-400">
						54<span className="text-muted-foreground">/100</span>
					</span>
					<br />
					Tu te juges plus discipliné que tes trades ne le montrent.
				</p>
			</div>
			<div
				className="rise-in border-loss-fill/40 bg-loss-fill/10 rounded-[10px] border p-3"
				style={delay(2700)}
			>
				<p className="text-loss text-sm font-bold">Piège de la semaine</p>
				<p className="text-foreground/75 mt-0.5 text-xs leading-relaxed">
					Sans tes trades de revanche, ta semaine finissait à{" "}
					<span className="text-gain font-mono font-semibold">{usd(640)}</span>{" "}
					au lieu de{" "}
					<span className="text-loss font-mono font-semibold">{usd(-220)}</span>
					.
				</p>
			</div>
			<div
				className={cn(box, "rise-in flex items-center justify-between gap-3")}
				style={delay(3700)}
			>
				<div className="min-w-0">
					<p className="text-muted-foreground text-[11px]">
						Objectif pour la semaine prochaine
					</p>
					<p className="mt-0.5 text-xs font-semibold">
						Après une perte, 15 minutes de pause avant le trade suivant
					</p>
				</div>
				<span
					className="chip-pick border-primary bg-primary/20 shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold text-white"
					style={delay(4300)}
				>
					Choisi
				</span>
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

/** 5. Le bilan : ce que les émotions ont coûté, en clair. */
function ReviewScene() {
	// Identifiants propres à chaque copie de la scène (la démo en garde des copies invisibles).
	const clip = `film-${useId().replace(/[^\w-]/g, "")}`;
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
			<div className="grid flex-1 gap-2.5 sm:grid-cols-2">
				{/* Sur téléphone, seul le calendrier reste : la démo garde une hauteur raisonnable. */}
				<div className={cn(box, "rise-in hidden sm:block")} style={delay(250)}>
					<p className="mb-1.5 text-xs font-semibold">Résultat cumulé</p>
					<svg
						viewBox={`0 0 ${W} ${H}`}
						className="block h-auto w-full"
						role="img"
						aria-label="Exemple de courbe de résultat cumulé : un creux sous zéro, puis une hausse régulière"
					>
						<defs>
							<clipPath id={`${clip}-above`}>
								<rect x={0} y={0} width={W} height={ZERO} />
							</clipPath>
							<clipPath id={`${clip}-below`}>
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
						<g clipPath={`url(#${clip}-above)`}>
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
						<g clipPath={`url(#${clip}-below)`}>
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
				<MonthCalendar />
			</div>
		</div>
	);
}

// Mois d'exemple, jours de bourse seulement (0 = pas de trade). Total : +3 449 $,
// comme le résultat net affiché au-dessus.
const MONTH = [
	[412, -186, 0, 655, 238],
	[-354, 520, 310, 0, -120],
	[735, -410, 280, 190, 0],
	[460, 0, -260, 545, 434],
];
const FIRST_DAY = 2; // lundi 2 novembre

/** Le calendrier de résultats, comme sur le tableau de bord de l'app. */
function MonthCalendar() {
	return (
		<div className={cn(box, "rise-in")} style={delay(450)}>
			<div className="mb-2 flex items-baseline justify-between gap-2 text-xs">
				<span className="font-semibold">Novembre</span>
				<span className="text-gain font-mono font-semibold">{usd(3449)}</span>
			</div>
			<div className="grid grid-cols-5 gap-1">
				{["Lun", "Mar", "Mer", "Jeu", "Ven"].map((d) => (
					<span
						key={d}
						className="text-muted-foreground pb-0.5 text-center text-[10px] font-semibold"
					>
						{d}
					</span>
				))}
				{MONTH.flatMap((week, w) =>
					week.map((pnl, d) => {
						const day = FIRST_DAY + w * 7 + d;
						return (
							<span
								key={day}
								className={cn(
									"fade-in flex h-9 flex-col justify-between rounded-md border px-1 py-0.5 sm:h-10",
									pnl > 0
										? "border-gain-fill/35 bg-gain-fill/15"
										: pnl < 0
											? "border-loss-fill/35 bg-loss-fill/15"
											: "border-border/60 bg-background/25",
								)}
								style={delay(600 + (w * 5 + d) * 45)}
							>
								<span className="text-muted-foreground font-mono text-[9px] leading-none">
									{day}
								</span>
								{pnl !== 0 && (
									<span
										className={cn(
											"text-right font-mono text-[10px] leading-none font-semibold",
											pnl > 0 ? "text-gain" : "text-loss",
										)}
									>
										{pnl > 0 ? "+" : "−"}
										{Math.abs(pnl)}
									</span>
								)}
							</span>
						);
					}),
				)}
			</div>
		</div>
	);
}
