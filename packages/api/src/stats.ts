import { round2 } from "./trading";

export type ClosedTrade = {
	/** Jour du trade, AAAA-MM-JJ, dans le fuseau de l'utilisateur. */
	day: string;
	/** Résultat net (après frais). */
	pnl: number;
	rMultiple: number | null;
};

/**
 * Statistiques d'une série de trades clôturés, triés du plus ancien au plus récent.
 * Fonction pure : pas d'accès à la base, facile à tester.
 */
export function computeStats(trades: ClosedTrade[]) {
	let net = 0;
	let grossProfit = 0;
	let grossLoss = 0;
	let wins = 0;
	let losses = 0;
	let breakevens = 0;
	let best: number | null = null;
	let worst: number | null = null;
	let peak = 0;
	let maxDrawdown = 0;
	let rSum = 0;
	let rCount = 0;
	const days = new Map<string, { pnl: number; trades: number }>();

	for (const t of trades) {
		net += t.pnl;
		if (t.pnl > 0) {
			wins++;
			grossProfit += t.pnl;
		} else if (t.pnl < 0) {
			losses++;
			grossLoss -= t.pnl;
		} else {
			breakevens++;
		}
		best = best === null ? t.pnl : Math.max(best, t.pnl);
		worst = worst === null ? t.pnl : Math.min(worst, t.pnl);
		// Drawdown : plus forte baisse depuis le plus haut atteint, trade après trade.
		peak = Math.max(peak, net);
		maxDrawdown = Math.max(maxDrawdown, peak - net);
		if (t.rMultiple !== null) {
			rSum += t.rMultiple;
			rCount++;
		}
		const day = days.get(t.day) ?? { pnl: 0, trades: 0 };
		day.pnl += t.pnl;
		day.trades++;
		days.set(t.day, day);
	}

	let cumulative = 0;
	const equity = [...days.entries()].map(([day, d]) => {
		cumulative += d.pnl;
		return {
			day,
			pnl: round2(d.pnl),
			cumulative: round2(cumulative),
			trades: d.trades,
		};
	});

	const count = trades.length;
	return {
		tradeCount: count,
		wins,
		losses,
		breakevens,
		netPnl: round2(net),
		grossProfit: round2(grossProfit),
		grossLoss: round2(grossLoss),
		/** Part des trades gagnants, de 0 à 1. */
		winRate: count ? wins / count : null,
		/** Gains bruts ÷ pertes brutes. null s'il n'y a aucune perte. */
		profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
		avgWin: wins ? round2(grossProfit / wins) : null,
		/** Perte moyenne, en valeur positive. */
		avgLoss: losses ? round2(grossLoss / losses) : null,
		/** Résultat moyen par trade. */
		expectancy: count ? round2(net / count) : null,
		bestTrade: best === null ? null : round2(best),
		worstTrade: worst === null ? null : round2(worst),
		maxDrawdown: round2(maxDrawdown),
		avgR: rCount ? round2(rSum / rCount) : null,
		winningDays: equity.filter((d) => d.pnl > 0).length,
		losingDays: equity.filter((d) => d.pnl < 0).length,
		equity,
	};
}

export type Stats = ReturnType<typeof computeStats>;
