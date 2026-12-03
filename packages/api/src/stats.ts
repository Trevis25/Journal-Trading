import {
	EMOTION_BEFORE_INFO,
	type EmotionBefore,
	type ScoreBand,
	scoreBand,
} from "./score";
import { round2 } from "./trading";

export type ClosedTrade = {
	/** Jour du trade, AAAA-MM-JJ, dans le fuseau de l'utilisateur. */
	day: string;
	/** Résultat net (après frais). */
	pnl: number;
	rMultiple: number | null;
	score?: number | null;
	scoreDiscipline?: number | null;
	scorePsychology?: number | null;
	scoreExecution?: number | null;
	emotionBefore?: EmotionBefore | null;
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
	let scoreSum = 0;
	let scored = 0;
	const lowScore = { trades: 0, pnl: 0 };
	const parts = {
		discipline: { sum: 0, n: 0 },
		psychology: { sum: 0, n: 0 },
		execution: { sum: 0, n: 0 },
	};
	const emotional = { trades: 0, pnl: 0 };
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
		if (t.score != null) {
			scoreSum += t.score;
			scored++;
			if (t.score < 50) {
				lowScore.trades++;
				lowScore.pnl += t.pnl;
			}
		}
		for (const [key, value] of [
			["discipline", t.scoreDiscipline],
			["psychology", t.scorePsychology],
			["execution", t.scoreExecution],
		] as const) {
			if (value != null) {
				parts[key].sum += value;
				parts[key].n++;
			}
		}
		if (t.emotionBefore && EMOTION_BEFORE_INFO[t.emotionBefore].risky) {
			emotional.trades++;
			emotional.pnl += t.pnl;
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
		/** Score moyen des trades notés (sur 100). */
		avgScore: scored ? Math.round(scoreSum / scored) : null,
		scoredTrades: scored,
		/** Moyenne de chaque partie du score (sur 40, 40 et 20). */
		scoreParts: {
			discipline: parts.discipline.n
				? Math.round(parts.discipline.sum / parts.discipline.n)
				: null,
			psychology: parts.psychology.n
				? Math.round(parts.psychology.sum / parts.psychology.n)
				: null,
			execution: parts.execution.n
				? Math.round(parts.execution.sum / parts.execution.n)
				: null,
		},
		/** Trades notés sous 50 et leur résultat net. */
		lowScore: { trades: lowScore.trades, pnl: round2(lowScore.pnl) },
		/** Trades pris sous une émotion à risque (FOMO, revanche…) et leur résultat net. */
		emotional: { trades: emotional.trades, pnl: round2(emotional.pnl) },
		equity,
	};
}

export type EmotionTrade = {
	pnl: number;
	score: number | null;
	emotionBefore: EmotionBefore | null;
	/** 1 = lundi … 7 = dimanche (jour du trade). */
	weekday: number;
	/** Heure d'ouverture, de 0 à 23. */
	hour: number;
	/** Erreurs notées sur le trade (« Stop déplacé »…). */
	mistakes?: string[];
};

type Bucket = { trades: number; wins: number; pnl: number; losses: number };
const bucket = (): Bucket => ({ trades: 0, wins: 0, pnl: 0, losses: 0 });
function add(b: Bucket, pnl: number) {
	b.trades++;
	b.pnl += pnl;
	if (pnl > 0) b.wins++;
	if (pnl < 0) b.losses += pnl;
}
const out = (b: Bucket) => ({
	trades: b.trades,
	wins: b.wins,
	pnl: round2(b.pnl),
	/** Somme des seuls trades perdants (négative). */
	losses: round2(b.losses),
});

/** Résultats ventilés par émotion, tranche de score, jour de la semaine et heure. Fonction pure. */
export function computeEmotionStats(trades: EmotionTrade[]) {
	const byEmotion = new Map<
		EmotionBefore,
		Bucket & { scoreSum: number; scored: number }
	>();
	const byBand = new Map<ScoreBand, Bucket>();
	const byWeekday = new Map<number, Bucket>();
	const byHour = new Map<number, Bucket>();
	const byMistake = new Map<string, Bucket>();
	const withMistake = bucket();
	const all = bucket();
	const emotional = bucket();
	const composed = bucket();
	let unchecked = 0;
	let scoreSum = 0;
	let scored = 0;

	for (const t of trades) {
		add(all, t.pnl);
		if (t.emotionBefore) {
			const e = byEmotion.get(t.emotionBefore) ?? {
				...bucket(),
				scoreSum: 0,
				scored: 0,
			};
			add(e, t.pnl);
			if (t.score !== null) {
				e.scoreSum += t.score;
				e.scored++;
			}
			byEmotion.set(t.emotionBefore, e);
			add(
				EMOTION_BEFORE_INFO[t.emotionBefore].risky ? emotional : composed,
				t.pnl,
			);
		} else {
			unchecked++;
		}
		if (t.score !== null) {
			scoreSum += t.score;
			scored++;
			const band = scoreBand(t.score);
			const b = byBand.get(band) ?? bucket();
			add(b, t.pnl);
			byBand.set(band, b);
		}
		const w = byWeekday.get(t.weekday) ?? bucket();
		add(w, t.pnl);
		byWeekday.set(t.weekday, w);
		const h = byHour.get(t.hour) ?? bucket();
		add(h, t.pnl);
		byHour.set(t.hour, h);
		if (t.mistakes?.length) {
			add(withMistake, t.pnl);
			for (const name of t.mistakes) {
				const m = byMistake.get(name) ?? bucket();
				add(m, t.pnl);
				byMistake.set(name, m);
			}
		}
	}

	return {
		closedTrades: trades.length,
		checkedTrades: trades.length - unchecked,
		uncheckedTrades: unchecked,
		avgScore: scored ? Math.round(scoreSum / scored) : null,
		/** Tous les trades clôturés de la période. */
		all: out(all),
		/** FOMO, revanche, euphorie, peur, ennui. */
		emotional: out(emotional),
		/** Calme, confiant, neutre. */
		composed: out(composed),
		byEmotion: [...byEmotion.entries()]
			.map(([emotion, b]) => ({
				emotion,
				...out(b),
				avgScore: b.scored ? Math.round(b.scoreSum / b.scored) : null,
			}))
			.sort((a, b) => a.pnl - b.pnl),
		byScoreBand: (["low", "mid", "high"] as const).map((band) => ({
			band,
			...out(byBand.get(band) ?? bucket()),
		})),
		byWeekday: [...byWeekday.entries()]
			.sort(([a], [b]) => a - b)
			.map(([weekday, b]) => ({ weekday, ...out(b) })),
		byHour: [...byHour.entries()]
			.sort(([a], [b]) => a - b)
			.map(([hour, b]) => ({ hour, ...out(b) })),
		/** Trades avec au moins une erreur notée (un trade compte une fois). */
		withMistake: out(withMistake),
		/** Par erreur, la plus coûteuse d'abord (un trade à deux erreurs compte dans les deux). */
		byMistake: [...byMistake.entries()]
			.map(([name, b]) => ({ name, ...out(b) }))
			.sort((a, b) => a.pnl - b.pnl),
	};
}

export type EmotionStats = ReturnType<typeof computeEmotionStats>;

export type Stats = ReturnType<typeof computeStats>;
