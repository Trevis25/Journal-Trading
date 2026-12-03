/**
 * Score de comportement d'un trade, sur 100 : discipline 40, psychologie 40, exécution 20.
 * Il note la qualité du comportement, pas le résultat : un trade perdant mais discipliné
 * peut dépasser 80, un gain pris sur un coup de tête, non.
 *
 * Module pur, sans dépendance serveur : le formulaire l'importe pour afficher le score
 * pendant la saisie, et l'API pour l'enregistrer. Les points sont une première
 * proposition (fiche produit), à ajuster.
 */

export const EMOTIONS_BEFORE = [
	"calm",
	"confident",
	"neutral",
	"bored",
	"fear",
	"greed",
	"fomo",
	"revenge",
] as const;
export type EmotionBefore = (typeof EMOTIONS_BEFORE)[number];

/** Points de psychologie (sur 25) et caractère « à risque » de chaque émotion. */
export const EMOTION_BEFORE_INFO: Record<
	EmotionBefore,
	{
		label: string;
		hint: string;
		points: number;
		risky: boolean;
		/** Pour expliquer une perte : « pris pour te refaire ». */
		reason?: string;
	}
> = {
	calm: {
		label: "Calme",
		hint: "Serein et concentré",
		points: 25,
		risky: false,
	},
	confident: {
		label: "Confiant",
		hint: "Sûr de ton analyse",
		points: 25,
		risky: false,
	},
	neutral: {
		label: "Neutre",
		hint: "Rien de particulier",
		points: 20,
		risky: false,
	},
	bored: {
		label: "Ennui",
		hint: "Trader pour trader",
		points: 10,
		risky: true,
		reason: "pris par ennui",
	},
	fear: {
		label: "Peur",
		hint: "Stress, peur de perdre",
		points: 10,
		risky: true,
		reason: "pris sous la peur",
	},
	greed: {
		label: "Euphorie",
		hint: "Excès de confiance après des gains",
		points: 5,
		risky: true,
		reason: "pris dans l'euphorie",
	},
	fomo: {
		label: "FOMO",
		hint: "Peur de rater le mouvement",
		points: 0,
		risky: true,
		reason: "pris en FOMO",
	},
	revenge: {
		label: "Revanche",
		hint: "Envie de te refaire",
		points: 0,
		risky: true,
		reason: "pris pour te refaire",
	},
};

export const RISKY_EMOTIONS = EMOTIONS_BEFORE.filter(
	(e) => EMOTION_BEFORE_INFO[e].risky,
);

export const EMOTIONS_AFTER = [
	"satisfied",
	"relieved",
	"indifferent",
	"frustrated",
	"angry",
] as const;
export type EmotionAfter = (typeof EMOTIONS_AFTER)[number];

export const EMOTION_AFTER_LABEL: Record<EmotionAfter, string> = {
	satisfied: "Satisfait",
	relieved: "Soulagé",
	indifferent: "Indifférent",
	frustrated: "Frustré",
	angry: "En colère",
};

/** Sens du trade : +1 à l'achat, −1 à la vente. */
const direction = (side: "long" | "short") => (side === "long" ? 1 : -1);

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * R obtenu, calculé sur les prix : (sortie − entrée) ÷ (entrée − stop), signé selon le sens.
 * Il ne dépend ni de la taille ni de la valeur du point.
 */
export function computeR(
	side: "long" | "short",
	entry: number | null,
	exit: number | null,
	stop: number | null,
) {
	if (entry === null || exit === null || stop === null || entry === stop)
		return null;
	const r = round2((direction(side) * (exit - entry)) / Math.abs(entry - stop));
	return Number.isFinite(r) && Math.abs(r) < 1e7 ? r : null;
}

/** R visé : distance jusqu'à l'objectif rapportée au risque. Null s'il n'a pas de sens. */
export function computeRTarget(
	side: "long" | "short",
	entry: number | null,
	takeProfit: number | null,
	stop: number | null,
) {
	const r = computeR(side, entry, takeProfit, stop);
	return r !== null && r > 0 ? r : null;
}

export type ScoreInput = {
	closed: boolean;
	emotionBefore: EmotionBefore | null;
	/** De 1 (faible) à 5 (forte). */
	intensity: number | null;
	followedPlan: boolean | null;
	stopPlaced: boolean | null;
	sizeRespected: boolean | null;
	exitAsPlanned: boolean | null;
	rMultiple: number | null;
	rTarget: number | null;
	/** Règles de la stratégie choisie : combien sont cochées. Null : pas de stratégie, ou sans règle. */
	setupRules?: { total: number; followed: number } | null;
};

type Part = "discipline" | "psychology" | "execution";

export const PART_WEIGHTS: Record<Part, number> = {
	discipline: 40,
	psychology: 40,
	execution: 20,
};

export const PART_LABEL: Record<Part, string> = {
	discipline: "Discipline",
	psychology: "Psychologie",
	execution: "Exécution",
};

export type Criterion = {
	key: string;
	part: Part;
	label: string;
	max: number;
	/** Null : pas renseigné, le critère ne compte pas. */
	points: number | null;
};

const yesNo = (v: boolean | null, max: number) =>
	v === null ? null : v ? max : 0;

/** Points de « R obtenu par rapport au R visé » (sur 10). */
function rPoints(r: number | null, target: number | null) {
	if (r === null || target === null) return null;
	if (r >= target * 0.95) return 10; // objectif atteint
	if (r > 0) return (10 * r) / target; // gain coupé avant l'objectif
	if (r >= -1.1) return 5; // perte contenue au stop
	return 0; // perte laissée filer au-delà du stop
}

/** Points des règles de la stratégie (sur 10), au prorata des règles cochées. */
function setupPoints(rules: { total: number; followed: number } | null) {
	if (!rules || rules.total <= 0) return null;
	return (10 * Math.min(rules.followed, rules.total)) / rules.total;
}

export function scoreTrade(input: ScoreInput) {
	const emotion = input.emotionBefore
		? EMOTION_BEFORE_INFO[input.emotionBefore]
		: null;
	const criteria: Criterion[] = [
		{
			key: "plan",
			part: "discipline",
			label: "Plan suivi",
			max: 10,
			points: yesNo(input.followedPlan, 10),
		},
		{
			key: "stop",
			part: "discipline",
			label: "Stop placé dès l'entrée",
			max: 10,
			points: yesNo(input.stopPlaced, 10),
		},
		{
			key: "size",
			part: "discipline",
			label: "Taille prévue respectée",
			max: 10,
			points: yesNo(input.sizeRespected, 10),
		},
		{
			key: "setup",
			part: "discipline",
			label: "Règles de la stratégie",
			max: 10,
			points: setupPoints(input.setupRules ?? null),
		},
		{
			key: "emotion",
			part: "psychology",
			label: emotion ? `Émotion : ${emotion.label}` : "Émotion avant le trade",
			max: 25,
			points: emotion ? emotion.points : null,
		},
		{
			key: "intensity",
			part: "psychology",
			label: "Intensité de l'émotion",
			max: 15,
			points:
				input.intensity === null
					? null
					: (15 * (5 - Math.min(5, Math.max(1, input.intensity)))) / 4,
		},
	];
	if (input.closed) {
		criteria.push(
			{
				key: "exit",
				part: "execution",
				label: "Sortie conforme au plan",
				max: 10,
				points: yesNo(input.exitAsPlanned, 10),
			},
			{
				key: "r",
				part: "execution",
				label: "R obtenu par rapport au R visé",
				max: 10,
				points: rPoints(input.rMultiple, input.rTarget),
			},
		);
	}

	// Chaque partie est ramenée à son poids d'après les seuls critères renseignés.
	const parts = {} as Record<Part, { score: number; max: number } | null>;
	let weighted = 0;
	let weights = 0;
	for (const part of Object.keys(PART_WEIGHTS) as Part[]) {
		const answered = criteria.filter(
			(c) => c.part === part && c.points !== null,
		);
		const max = answered.reduce((s, c) => s + c.max, 0);
		if (max === 0) {
			parts[part] = null;
			continue;
		}
		const ratio = answered.reduce((s, c) => s + (c.points ?? 0), 0) / max;
		parts[part] = {
			score: Math.round(ratio * PART_WEIGHTS[part]),
			max: PART_WEIGHTS[part],
		};
		weighted += ratio * PART_WEIGHTS[part];
		weights += PART_WEIGHTS[part];
	}

	// Pas d'émotion déclarée : pas de score (le check-in n'est pas fait).
	const total =
		emotion === null || weights === 0
			? null
			: Math.round((weighted / weights) * 100);

	const answered = criteria.filter((c) => c.points !== null).length;
	return { total, parts, criteria, answered };
}

export type TradeScore = ReturnType<typeof scoreTrade>;

/** Tranche de score : sous 50, de 50 à 74, 75 et plus. */
export type ScoreBand = "low" | "mid" | "high";
export const scoreBand = (score: number): ScoreBand =>
	score < 50 ? "low" : score < 75 ? "mid" : "high";

export const SCORE_BAND_LABEL: Record<ScoreBand, string> = {
	low: "Sous 50",
	mid: "De 50 à 74",
	high: "75 et plus",
};
