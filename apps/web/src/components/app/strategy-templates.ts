/**
 * Modèles de stratégies proposés sur la page Stratégies : le trader en choisit
 * un, le formulaire se remplit, il l'adapte puis l'enregistre. Rien n'est créé
 * avant qu'il valide. Ce sont des exemples de setups connus, pas des conseils.
 *
 * Limites du serveur (packages/api/src/setups.ts) : nom ≤ 60 caractères,
 * règle ≤ 120 caractères.
 */

type Market = "forex" | "indices" | "crypto" | "stocks" | "commodities";
type Style = "scalping" | "day_trading" | "swing";

export type StrategyTemplate = {
	key: string;
	name: string;
	description: string;
	/** Marchés où le setup s'utilise ; vide = tous. */
	markets: Market[];
	/** Styles concernés ; vide = tous. */
	styles: Style[];
	rules: string[];
};

export const STRATEGY_TEMPLATES: StrategyTemplate[] = [
	{
		key: "opening-range",
		name: "Cassure du range d'ouverture",
		description:
			"À l'ouverture de la séance : on trade la sortie du range des 15 premières minutes.",
		markets: ["indices", "stocks"],
		styles: ["scalping", "day_trading"],
		rules: [
			"Range des 15 premières minutes tracé avant d'entrer",
			"Entrée sur clôture de bougie hors du range",
			"Stop de l'autre côté du range, ou au milieu",
			"Gain visé au moins 2 fois le risque",
		],
	},
	{
		key: "pullback",
		name: "Pullback dans la tendance",
		description:
			"Attendre que le prix revienne dans une tendance claire, puis entrer dans son sens.",
		markets: [],
		styles: ["day_trading", "swing"],
		rules: [
			"Tendance claire sur l'unité de temps supérieure",
			"Retour sur une zone de valeur (moyenne mobile, ancien niveau)",
			"Bougie de rejet dans le sens de la tendance avant d'entrer",
			"Stop derrière le dernier creux ou le dernier sommet",
		],
	},
	{
		key: "support-resistance",
		name: "Rebond sur support ou résistance",
		description:
			"Un niveau déjà respecté plusieurs fois, et un signal de rejet dessus.",
		markets: [],
		styles: [],
		rules: [
			"Niveau touché au moins 2 fois auparavant",
			"Signal de rejet clair sur le niveau",
			"Stop de l'autre côté du niveau",
			"Pas d'annonce économique majeure dans les 30 minutes",
		],
	},
	{
		key: "asian-range",
		name: "Cassure du range asiatique",
		description:
			"Le range de la nuit est cassé à l'ouverture de Londres, et le prix part dans ce sens.",
		markets: ["forex"],
		styles: ["scalping", "day_trading"],
		rules: [
			"Range de la session asiatique tracé avant l'ouverture de Londres",
			"Entrée dans les 3 heures qui suivent l'ouverture de Londres",
			"Stop de l'autre côté du range, ou au milieu",
			"Spread normal au moment d'entrer",
		],
	},
	{
		key: "liquidity-sweep",
		name: "Balayage de liquidité, puis retournement",
		description:
			"Le prix dépasse un plus haut ou un plus bas évident, puis repart dans l'autre sens.",
		markets: ["forex", "indices", "crypto", "commodities"],
		styles: ["scalping", "day_trading"],
		rules: [
			"Un plus haut ou un plus bas évident a été dépassé",
			"Retour rapide du prix de l'autre côté du niveau",
			"Cassure de structure dans le sens du retournement",
			"Stop au-delà de la mèche du balayage",
		],
	},
	{
		key: "vwap",
		name: "Rebond sur le VWAP",
		description:
			"En intraday, le VWAP sert de support ou de résistance dans le sens de la séance.",
		markets: ["indices", "stocks"],
		styles: ["scalping", "day_trading"],
		rules: [
			"Prix du même côté du VWAP depuis l'ouverture",
			"Retour sur le VWAP avec un volume en baisse",
			"Bougie de rejet sur le VWAP avant d'entrer",
			"Stop de l'autre côté du VWAP",
		],
	},
	{
		key: "range",
		name: "Range : acheter en bas, vendre en haut",
		description: "Un marché sans tendance, entre deux bornes nettes.",
		markets: ["forex", "crypto", "commodities"],
		styles: ["scalping", "day_trading"],
		rules: [
			"Deux bornes nettes, touchées au moins 2 fois chacune",
			"Entrée près d'une borne, jamais au milieu du range",
			"Stop juste au-delà de la borne",
			"Objectif placé avant la borne opposée",
		],
	},
	{
		key: "swing-trend",
		name: "Swing en tendance (H4 ou daily)",
		description:
			"Suivre une tendance sur plusieurs jours, en entrant sur un repli.",
		markets: [],
		styles: ["swing"],
		rules: [
			"Tendance nette en daily",
			"Entrée sur un repli en H4 vers une zone de valeur",
			"Stop derrière le dernier creux ou le dernier sommet de swing",
			"Pas d'entrée juste avant une annonce majeure ou le week-end",
		],
	},
];

/**
 * Règle ajoutée au modèle selon les pièges déclarés à l'onboarding : l'angle
 * psychologie du produit, appliqué à la stratégie.
 */
export const TRAP_RULES: Record<string, string> = {
	revenge: "Pas de trade dans les 15 minutes après une perte",
	fomo: "J'entre sur mon signal, jamais après une bougie déjà partie",
	cut_winners: "Je laisse le trade aller jusqu'à mon objectif ou mon stop",
	hold_losers: "Je ne déplace jamais mon stop plus loin",
	overtrading: "Au maximum 2 trades sur ce setup par séance",
	no_plan: "Ce setup était prévu dans mon plan du jour",
};

const MARKET_LABELS: Record<Market, string> = {
	forex: "Forex",
	indices: "Indices",
	crypto: "Crypto",
	stocks: "Actions",
	commodities: "Matières premières",
};

const STYLE_LABELS: Record<Style, string> = {
	scalping: "Scalping",
	day_trading: "Day trading",
	swing: "Swing",
};

/** « Indices, Actions · Scalping, Day trading » ; « Tous marchés » si vide. */
export function templateTags(t: StrategyTemplate) {
	const markets = t.markets.length
		? t.markets.map((m) => MARKET_LABELS[m]).join(", ")
		: "Tous marchés";
	const styles = t.styles.length
		? t.styles.map((s) => STYLE_LABELS[s]).join(", ")
		: "Tous styles";
	return `${markets} · ${styles}`;
}

export type TemplateProfile = {
	markets: string[];
	style: string | null;
	struggles: string[];
};

/**
 * Adéquation d'un modèle au profil : 0 s'il ne correspond pas à ses marchés
 * ou à son style. Un modèle ciblé passe devant un modèle « tous marchés ».
 */
function fit(t: StrategyTemplate, p: TemplateProfile) {
	const market =
		t.markets.length === 0 || t.markets.some((m) => p.markets.includes(m));
	const style =
		t.styles.length === 0 ||
		(p.style !== null && t.styles.includes(p.style as Style));
	if (!market || !style) return 0;
	return 1 + (t.markets.length > 0 ? 1 : 0) + (t.styles.length > 0 ? 1 : 0);
}

/** Au plus 3 modèles mis en avant pour ce profil. */
const MAX_SUGGESTED = 3;

/**
 * Les modèles dans l'ordre d'affichage : ceux qui correspondent au profil
 * d'abord (marqués `suggested`), puis les autres dans l'ordre de la liste.
 */
export function orderedTemplates(profile: TemplateProfile | null) {
	if (!profile) {
		return STRATEGY_TEMPLATES.map((t) => ({ template: t, suggested: false }));
	}
	const ranked = STRATEGY_TEMPLATES.map((t, i) => ({
		template: t,
		score: fit(t, profile),
		i,
	})).sort((a, b) => b.score - a.score || a.i - b.i);
	return ranked.map((r, rank) => ({
		template: r.template,
		suggested: r.score > 0 && rank < MAX_SUGGESTED,
	}));
}

/** Règles anti-pièges du profil (2 au plus, comme à l'onboarding). */
export function trapRules(profile: TemplateProfile | null) {
	if (!profile) return [];
	return profile.struggles
		.map((s) => ({ struggle: s, rule: TRAP_RULES[s] }))
		.filter((r): r is { struggle: string; rule: string } => !!r.rule)
		.slice(0, 2);
}
