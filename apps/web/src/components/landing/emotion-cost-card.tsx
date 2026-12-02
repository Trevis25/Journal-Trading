"use client";

import { cn } from "@journal-trading/ui/lib/utils";

import { useCountUp, useInView } from "@/lib/motion";

import { usd } from "./format";

// Exemple cohérent : les émotions à risque (revanche, euphorie, FOMO) coûtent
// 2 546 $ ; sans elles, −1 357 $ deviendrait +1 189 $.
const ROWS = [
	{ label: "Revanche", pnl: -1073 },
	{ label: "Euphorie", pnl: -1000 },
	{ label: "FOMO", pnl: -473 },
	{ label: "Neutre", pnl: -187 },
	{ label: "Calme", pnl: 1376 },
];
const MAX = Math.max(...ROWS.map((r) => Math.abs(r.pnl)));

/** Carte d'exemple : le coût des émotions défile et les barres poussent à l'arrivée. */
export function EmotionCostCard({ className }: { className?: string }) {
	const [ref, inView] = useInView<HTMLDivElement>();
	const cost = useCountUp(-2546, inView, { duration: 1600 });
	// Avant d'être vues, les barres attendent à zéro ; rendu serveur : état final.
	const waiting = inView === false;

	return (
		<div
			ref={ref}
			className={cn(
				"bg-card border-border relative rounded-2xl border p-5 sm:p-6",
				className,
			)}
		>
			<p className="text-muted-foreground text-[13px]">
				Ce que tes émotions t'ont coûté · exemple
			</p>
			<p className="text-loss mt-1 font-mono text-4xl font-bold tracking-tight">
				<span aria-hidden="true">{usd(Math.round(cost))}</span>
				<span className="sr-only">{usd(-2546)}</span>
			</p>
			<p className="text-foreground/70 mt-1.5 mb-4 text-[13px]">
				Sans ces trades, ton résultat aurait été de{" "}
				<strong className="text-foreground font-mono">{usd(1189)}</strong> au
				lieu de{" "}
				<strong className="text-foreground font-mono">{usd(-1357)}</strong>.
			</p>
			<table className="w-full border-collapse text-sm">
				<caption className="sr-only">
					Résultat par émotion avant le trade (exemple)
				</caption>
				<tbody>
					{ROWS.map((r, i) => (
						<tr key={r.label} className="border-border border-t">
							<th
								scope="row"
								className="w-24 py-2 pr-3 text-left font-semibold"
							>
								{r.label}
							</th>
							<td className="py-2" aria-hidden="true">
								<div className="relative h-2.5">
									<div className="bg-input absolute inset-y-[-3px] left-1/2 w-px" />
									<div
										className={cn(
											"absolute inset-y-0",
											r.pnl < 0
												? "bg-loss-fill grow-x-r right-1/2 rounded-l-[3px]"
												: "bg-gain-fill left-1/2 rounded-r-[3px]",
											inView && "grow-x",
											waiting && "scale-x-0",
										)}
										style={
											{
												width: `${(Math.abs(r.pnl) / MAX) * 50}%`,
												"--i": i,
												"--delay": "150ms",
											} as React.CSSProperties
										}
									/>
								</div>
							</td>
							<td
								className={cn(
									"w-24 py-2 pl-3 text-right font-mono font-semibold whitespace-nowrap",
									r.pnl < 0 ? "text-loss" : "text-gain",
								)}
							>
								{usd(r.pnl)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
