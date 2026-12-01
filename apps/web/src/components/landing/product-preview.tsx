import { LogoMark } from "@/components/brand/logo";

/**
 * Aperçu du produit dans la hero : « ce que tes émotions te coûtent ».
 * Données d'exemple, à remplacer par une capture du vrai tableau de bord dès qu'il existe.
 */

const CURVE = [
	0, 120, 90, 210, 260, 180, 60, -80, 40, 150, 230, 300, 280, 360, 420, 300,
	170, 230, 340, 410, 480, 520, 460, 540, 600, 660,
];
/** Plages de trades émotionnels (indices de début et de fin dans CURVE). */
const ZONES = [
	{ from: 4, to: 7, label: "Revenge" },
	{ from: 14, to: 16, label: "FOMO" },
];
export const EMOTION_COSTS = [
	{ label: "Revenge trading", amount: 620 },
	{ label: "FOMO", amount: 410 },
	{ label: "Peur de perdre", amount: 210 },
];

const W = 520;
const H = 150;
const PAD = 8;
const min = Math.min(...CURVE);
const max = Math.max(...CURVE);
const x = (i: number) => PAD + (i / (CURVE.length - 1)) * (W - PAD * 2);
const y = (v: number) => PAD + (1 - (v - min) / (max - min)) * (H - PAD * 2);
const linePath = CURVE.map(
	(v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
).join(" ");
const areaPath = `${linePath} L${x(CURVE.length - 1)},${H} L${x(0)},${H} Z`;

const euro = (n: number) =>
	new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency: "EUR",
		maximumFractionDigits: 0,
	})
		.format(n)
		// La police n'a pas l'espace fine insécable (U+202F) : espace insécable classique.
		.replace(/ /g, " ");

export function ProductPreview() {
	const total = EMOTION_COSTS.reduce((sum, c) => sum + c.amount, 0);
	const biggest = Math.max(...EMOTION_COSTS.map((c) => c.amount));

	return (
		<div className="relative">
			<div className="border-border/70 bg-background/80 shadow-primary/10 rounded-3xl border p-5 shadow-2xl backdrop-blur sm:p-6">
				<div className="flex items-center justify-between gap-3">
					<p className="text-muted-foreground text-sm font-medium">
						Ce mois-ci
					</p>
					<span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 text-[11px] font-medium">
						Données d'exemple
					</span>
				</div>

				<p className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
					−{euro(total)}
				</p>
				<p className="text-muted-foreground text-sm">
					perdus à cause de tes émotions
				</p>

				<svg
					viewBox={`0 0 ${W} ${H}`}
					className="mt-4 h-auto w-full"
					role="img"
					aria-label="Courbe de capital avec les pertes émotionnelles surlignées"
				>
					<defs>
						<linearGradient id="equity-fill" x1="0" x2="0" y1="0" y2="1">
							<stop
								offset="0%"
								style={{ stopColor: "var(--primary)", stopOpacity: 0.22 }}
							/>
							<stop
								offset="100%"
								style={{ stopColor: "var(--primary)", stopOpacity: 0 }}
							/>
						</linearGradient>
					</defs>
					{ZONES.map((z) => (
						<g key={z.label}>
							<rect
								x={x(z.from)}
								y={0}
								width={x(z.to) - x(z.from)}
								height={H}
								rx={6}
								className="fill-primary/10"
							/>
							<text
								x={(x(z.from) + x(z.to)) / 2}
								y={14}
								textAnchor="middle"
								className="fill-primary text-[11px] font-semibold"
							>
								{z.label}
							</text>
						</g>
					))}
					<path d={areaPath} fill="url(#equity-fill)" />
					<path
						d={linePath}
						pathLength={1}
						fill="none"
						strokeWidth={2.5}
						strokeLinejoin="round"
						strokeLinecap="round"
						className="draw-line stroke-primary"
					/>
				</svg>

				<ul className="mt-4 space-y-2.5">
					{EMOTION_COSTS.map((c) => (
						<li key={c.label} className="text-sm">
							<div className="flex justify-between">
								<span className="font-medium">{c.label}</span>
								<span className="font-semibold tabular-nums">
									−{euro(c.amount)}
								</span>
							</div>
							<div className="bg-muted mt-1 h-1.5 rounded-full">
								<div
									className="bg-primary h-full rounded-full"
									style={{
										width: `${(c.amount / biggest) * 100}%`,
										opacity: 0.4 + (c.amount / biggest) * 0.6,
									}}
								/>
							</div>
						</li>
					))}
				</ul>
			</div>

			{/* Alerte automatique, posée sur la carte. */}
			<div className="border-border/70 bg-background shadow-primary/10 relative -mt-4 ml-auto flex max-w-sm items-start gap-3 rounded-2xl border p-4 shadow-xl sm:-mr-6">
				<LogoMark className="size-7" />
				<p className="text-sm leading-snug">
					<span className="font-semibold">Alerte :</span> après 2 pertes
					d'affilée, tu doubles ta taille de position. Fais une pause de 15
					minutes.
				</p>
			</div>
		</div>
	);
}
