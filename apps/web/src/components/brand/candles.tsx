import { cn } from "@journal-trading/ui/lib/utils";

/**
 * Fond décoratif : un graphique en bougies japonaises avec sa moyenne mobile.
 * Le dessin est tiré d'une graine fixe : identique côté serveur et navigateur,
 * donc pas d'écart à l'hydratation.
 */

type Candle = {
	cx: number;
	top: number;
	height: number;
	high: number;
	low: number;
	up: boolean;
};

function draw(
	seed: number,
	count: number,
	width: number,
	height: number,
	padY: number,
) {
	let s = seed % 2147483647 || 1;
	const rnd = () => {
		s = (s * 16807) % 2147483647;
		return s / 2147483647;
	};
	let price = 100;
	const raw: { open: number; close: number; high: number; low: number }[] = [];
	for (let i = 0; i < count; i++) {
		const open = price;
		const close = open + (rnd() - 0.45) * 7 + 0.3;
		raw.push({
			open,
			close,
			high: Math.max(open, close) + rnd() * 3.4,
			low: Math.min(open, close) - rnd() * 3.4,
		});
		price = close;
	}
	const lo = Math.min(...raw.map((c) => c.low));
	const hi = Math.max(...raw.map((c) => c.high));
	const y = (v: number) => padY + ((hi - v) / (hi - lo)) * (height - padY * 2);
	const step = width / count;
	const candles: Candle[] = raw.map((c, i) => {
		const top = y(Math.max(c.open, c.close));
		return {
			cx: step * i + step / 2,
			top,
			height: Math.max(2, y(Math.min(c.open, c.close)) - top),
			high: y(c.high),
			low: y(c.low),
			up: c.close >= c.open,
		};
	});
	const ma = raw
		.map((_, i) => {
			const win = raw.slice(Math.max(0, i - 7), i + 1);
			const avg = win.reduce((sum, c) => sum + c.close, 0) / win.length;
			return `${i ? "L" : "M"}${(step * i + step / 2).toFixed(1)},${y(avg).toFixed(1)}`;
		})
		.join(" ");
	return { candles, ma, bodyWidth: step * 0.55 };
}

export function Candles({
	seed = 20261201,
	count = 64,
	opacity = 0.25,
	width = 1440,
	height = 900,
	gridLines = 0,
	className,
}: {
	seed?: number;
	count?: number;
	/** Intensité du décor, de 0 à 1. */
	opacity?: number;
	width?: number;
	height?: number;
	/** Lignes horizontales de grille, comme sur une plateforme de trading. */
	gridLines?: number;
	className?: string;
}) {
	const { candles, ma, bodyWidth } = draw(
		seed,
		count,
		width,
		height,
		height * 0.1,
	);
	return (
		<svg
			viewBox={`0 0 ${width} ${height}`}
			preserveAspectRatio="xMidYMid slice"
			aria-hidden="true"
			className={cn("pointer-events-none block size-full", className)}
		>
			{Array.from({ length: gridLines }, (_, i) => {
				const y = ((i + 1) * height) / (gridLines + 1);
				return (
					<line
						key={y}
						x1={0}
						x2={width}
						y1={y}
						y2={y}
						strokeWidth={1}
						className="stroke-border/70"
					/>
				);
			})}
			<g opacity={opacity}>
				{candles.map((c) => (
					<g
						key={c.cx}
						className={
							c.up
								? "fill-gain-fill stroke-gain-fill"
								: "fill-loss-fill stroke-loss-fill"
						}
					>
						<line
							x1={c.cx}
							x2={c.cx}
							y1={c.high}
							y2={c.low}
							strokeWidth={1.6}
						/>
						<rect
							x={c.cx - bodyWidth / 2}
							y={c.top}
							width={bodyWidth}
							height={c.height}
							rx={1.5}
							stroke="none"
						/>
					</g>
				))}
				<path
					d={ma}
					fill="none"
					className="stroke-primary"
					strokeWidth={2.5}
					strokeLinejoin="round"
				/>
			</g>
		</svg>
	);
}

/**
 * Fond d'en-tête de page : bougies et grille, effacées au centre (derrière le texte)
 * et vers le bas (raccord avec la suite de la page).
 */
export function CandleBackdrop({
	opacity = 0.35,
	seed,
	className,
}: {
	opacity?: number;
	seed?: number;
	className?: string;
}) {
	return (
		<div
			aria-hidden="true"
			className={cn("pointer-events-none absolute inset-0 -z-10", className)}
		>
			<div className="drift size-full">
				<Candles opacity={opacity} seed={seed} height={760} gridLines={5} />
			</div>
			<div className="candle-vignette" />
		</div>
	);
}

/**
 * Fond de bougies fixe derrière toute une page : il reste visible pendant le
 * défilement. Le graphique avance vers la gauche au fil de la page et
 * s'atténue après le haut de page (CSS .page-candles, sans JavaScript).
 * Le parent doit créer un contexte d'empilement (classe « isolate »).
 */
export function PageCandles({ opacity = 0.3 }: { opacity?: number }) {
	return (
		<div
			aria-hidden="true"
			className="page-candles pointer-events-none fixed inset-0 -z-10 overflow-hidden"
		>
			{/* Paysage (ordinateur, tablette) et portrait (téléphone) : chaque écran voit tout le graphique. */}
			<div className="page-candles-track hidden h-full w-[125%] sm:block">
				<Candles
					opacity={opacity}
					width={1800}
					height={900}
					count={80}
					gridLines={5}
				/>
			</div>
			<div className="page-candles-track h-full w-[125%] sm:hidden">
				<Candles
					opacity={opacity}
					width={560}
					height={1000}
					count={30}
					gridLines={7}
				/>
			</div>
		</div>
	);
}
