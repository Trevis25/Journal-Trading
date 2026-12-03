/**
 * Revue de la semaine, sans IA : le bilan chiffré d'une semaine (lundi →
 * dimanche, dans le fuseau du trader), le piège qui lui a le plus coûté, la
 * série de semaines revues et des idées d'objectif.
 *
 * Module pur. Le bilan est aussi la matière de la future revue commentée par
 * l'IA (offre supérieure) : elle lira ces chiffres et les réponses du trader,
 * sans rien recalculer.
 */
import { z } from "zod";

import { buildWhatIf, type InsightTrade, type Scenario } from "./insights";
import { EMOTION_BEFORE_INFO, type EmotionBefore } from "./score";

// --- Saisie -----------------------------------------------------------------

export const OBJECTIVE_KEPT = ["yes", "partly", "no"] as const;
export type ObjectiveKept = (typeof OBJECTIVE_KEPT)[number];

export const MAX_OBJECTIVE = 200;
const answer = z.string().trim().max(2000).nullable();

export const reviewInput = z.object({
	/** N'importe quel jour de la semaine : ramené au lundi. */
	week: z.iso.date(),
	rating: z.number().int().min(1).max(10).nullable(),
	objectiveKept: z.enum(OBJECTIVE_KEPT).nullable(),
	wentWell: answer,
	costMe: answer,
	nextObjective: z
		.string()
		.trim()
		.max(MAX_OBJECTIVE, `${MAX_OBJECTIVE} caractères maximum.`)
		.nullable(),
});
export type ReviewInput = z.infer<typeof reviewInput>;

// --- Dates (AAAA-MM-JJ, sans fuseau) ------------------------------------------

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(day: string, n: number) {
	const d = toDate(day);
	d.setUTCDate(d.getUTCDate() + n);
	return toDay(d);
}

/** 1 = lundi … 7 = dimanche. */
export const isoWeekday = (day: string) => toDate(day).getUTCDay() || 7;

/** Lundi de la semaine de ce jour. */
export const weekStartOf = (day: string) => addDays(day, 1 - isoWeekday(day));

/** Aujourd'hui dans le fuseau du trader. */
export const localDay = (tz: string, now = new Date()) =>
	new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);

/**
 * Semaine à revoir : dès le vendredi, celle en cours ; du lundi au jeudi,
 * la semaine passée, qu'on a encore le temps de revoir.
 */
export function dueWeek(today: string) {
	const current = weekStartOf(today);
	return isoWeekday(today) >= 5 ? current : addDays(current, -7);
}

/**
 * Semaines revues d'affilée, de la plus récente à la plus ancienne. Une
 * semaine sans trade ne casse pas la série (vacances), et la semaine encore
 * à revoir (voir dueWeek) non plus.
 */
export function reviewStreak(
	reviewed: Set<string>,
	traded: Set<string>,
	today: string,
) {
	const current = weekStartOf(today);
	const due = dueWeek(today);
	const all = [...reviewed, ...traded];
	if (!all.length) return 0;
	const earliest = all.sort()[0] ?? current;
	let streak = 0;
	for (let w = current; w >= earliest; w = addDays(w, -7)) {
		if (reviewed.has(w)) streak++;
		else if (w === current || w === due) continue;
		else if (traded.has(w)) break;
	}
	return streak;
}

// --- Bilan ------------------------------------------------------------------

export type WeekTrade = InsightTrade & { score: number | null };

const round2 = (n: number) => Math.round(n * 100) / 100;

function summarize(trades: WeekTrade[]) {
	const wins = trades.filter((t) => t.pnl > 0).length;
	const scored = trades.filter((t) => t.score !== null);
	return {
		trades: trades.length,
		wins,
		winRate: trades.length ? wins / trades.length : null,
		pnl: round2(trades.reduce((s, t) => s + t.pnl, 0)),
		/** Score moyen des trades notés (check-in rempli). */
		avgScore: scored.length
			? Math.round(
					scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length,
				)
			: null,
		scored: scored.length,
		/** Trades dont l'émotion avant d'entrer est renseignée. */
		checkins: trades.filter((t) => t.emotionBefore !== null).length,
	};
}
export type WeekSummary = ReturnType<typeof summarize>;

/** Le piège de la semaine : ce que le trader aurait gagné en l'évitant. */
export type WeekTrap = Scenario & {
	/** Début de phrase : « Sans tes trades pris pour te refaire ». */
	lead: string;
	/** Résultat de la semaine sans ces trades. */
	without: number;
};

/** Limites retenues pour le piège : on ne propose pas l'arrêt dès la 1re perte. */
const TRAP_LIMITS = new Set(["losses:2", "trades:3"]);

function weekTrap(trades: WeekTrade[], pnl: number): WeekTrap | null {
	const candidates = buildWhatIf(trades).scenarios.filter(
		(s) => s.pnl < 0 && (s.group !== "limit" || TRAP_LIMITS.has(s.id)),
	);
	const top = candidates[0];
	if (!top) return null;
	const lead =
		top.variant?.key === "trades"
			? `En te limitant à ${top.variant.value} trades par jour`
			: top.label;
	return { ...top, lead, without: round2(pnl - top.pnl) };
}

/**
 * Bilan d'une semaine et comparaison avec la précédente. `trades` couvre les
 * deux semaines (trades clôturés) ; `weekStart` est le lundi de la semaine revue.
 */
export function computeWeek(
	trades: WeekTrade[],
	weekStart: string,
	{ hasRules }: { hasRules: boolean },
) {
	const end = addDays(weekStart, 6);
	const week = trades.filter((t) => t.day >= weekStart && t.day <= end);
	const previous = trades.filter(
		(t) => t.day >= addDays(weekStart, -7) && t.day < weekStart,
	);
	const current = summarize(week);

	const days = Array.from({ length: 7 }, (_, i) => {
		const day = addDays(weekStart, i);
		const list = week.filter((t) => t.day === day);
		return {
			day,
			trades: list.length,
			pnl: round2(list.reduce((s, t) => s + t.pnl, 0)),
		};
	});
	const traded = days.filter((d) => d.trades > 0);
	const best = traded.reduce<(typeof days)[number] | null>(
		(a, d) => (!a || d.pnl > a.pnl ? d : a),
		null,
	);
	const worst = traded.reduce<(typeof days)[number] | null>(
		(a, d) => (!a || d.pnl < a.pnl ? d : a),
		null,
	);

	const risky = week.filter(
		(t) => t.emotionBefore && EMOTION_BEFORE_INFO[t.emotionBefore].risky,
	);
	const byEmotion = new Map<EmotionBefore, { trades: number; pnl: number }>();
	for (const t of risky) {
		const e = t.emotionBefore as EmotionBefore;
		const s = byEmotion.get(e) ?? { trades: 0, pnl: 0 };
		s.trades++;
		s.pnl += t.pnl;
		byEmotion.set(e, s);
	}
	const broken = week.filter((t) => t.brokeRule);

	return {
		current,
		previous: summarize(previous),
		days,
		/** Meilleur jour s'il est gagnant, pire jour s'il est perdant. */
		bestDay: best && best.pnl > 0 ? best : null,
		worstDay: worst && worst.pnl < 0 ? worst : null,
		/** Trades pris sous une émotion à risque (FOMO, revanche…). */
		riskyEmotions: {
			trades: risky.length,
			pnl: round2(risky.reduce((s, t) => s + t.pnl, 0)),
			emotions: [...byEmotion.entries()]
				.map(([emotion, s]) => ({
					emotion,
					label: EMOTION_BEFORE_INFO[emotion].label,
					trades: s.trades,
					pnl: round2(s.pnl),
				}))
				.sort((a, b) => a.pnl - b.pnl),
		},
		/** Trades qui enfreignent une règle active. Null si le trader n'a pas de règle. */
		brokenRules: hasRules
			? {
					trades: broken.length,
					pnl: round2(broken.reduce((s, t) => s + t.pnl, 0)),
				}
			: null,
		trap: weekTrap(week, current.pnl),
	};
}
export type WeekReport = ReturnType<typeof computeWeek>;

// --- Note et objectif ---------------------------------------------------------

/** La note que se donne le trader, face à son score moyen. */
export function selfImage(rating: number, avgScore: number) {
	const gap = rating * 10 - avgScore;
	if (gap > 15)
		return {
			tone: "over" as const,
			text: "Tu te juges plus discipliné que tes trades ne le montrent.",
		};
	if (gap < -15)
		return {
			tone: "under" as const,
			text: "Tes trades sont plus disciplinés que tu ne le penses : tu es dur avec toi.",
		};
	return {
		tone: "match" as const,
		text: "Ton ressenti colle à tes trades : tu te vois juste.",
	};
}

const EMOTION_OBJECTIVE: Partial<Record<EmotionBefore, string>> = {
	revenge: "Après une perte, 15 minutes de pause avant le trade suivant",
	fomo: "Entrée ratée : je laisse partir le trade",
	bored: "Pas de trade par ennui : seulement mes setups",
	fear: "Si je doute, je réduis ma taille au lieu de couper trop tôt",
	greed: "Après un gros gain, je garde ma taille habituelle",
};

/** Un objectif concret qui répond à un piège. */
function objectiveFor(s: Scenario): string | null {
	if (s.group === "emotion")
		return (
			EMOTION_OBJECTIVE[s.id.slice("emotion:".length) as EmotionBefore] ?? null
		);
	if (s.group === "mistake")
		return `Zéro trade « ${s.id.slice("mistake:".length)} »`;
	if (s.variant?.key === "losses")
		return `Je m'arrête après ${s.variant.value} pertes d'affilée dans la journée`;
	if (s.variant?.key === "trades")
		return `Au plus ${s.variant.value} trades par jour`;
	switch (s.id) {
		case "plan":
			return "Je ne prends que les trades écrits dans mon plan";
		case "stop":
			return "Un stop sur chaque trade, posé dès l'entrée";
		case "size":
			return "Toujours la taille prévue, même après une perte";
		case "setup":
			return "Je vérifie toutes les règles de ma stratégie avant d'entrer";
		case "rules":
			return "Aucune règle enfreinte de la semaine";
		default:
			return null;
	}
}

/** Idées d'objectif pour la semaine suivante, tirées des pièges de la semaine. */
export function objectiveIdeas(trades: WeekTrade[], weekStart: string) {
	const end = addDays(weekStart, 6);
	const week = trades.filter((t) => t.day >= weekStart && t.day <= end);
	const ideas: string[] = [];
	for (const s of buildWhatIf(week).scenarios) {
		if (s.pnl >= 0 || (s.group === "limit" && !TRAP_LIMITS.has(s.id))) continue;
		const idea = objectiveFor(s);
		if (idea && !ideas.includes(idea)) ideas.push(idea);
		if (ideas.length === 2) break;
	}
	const s = summarize(week);
	if (s.trades > 0 && s.checkins < s.trades)
		ideas.push("Remplir le check-in de chaque trade");
	if (!ideas.length) ideas.push("Écrire mon plan avant chaque séance");
	return ideas;
}
