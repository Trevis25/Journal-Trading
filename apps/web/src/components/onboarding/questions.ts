/** Questions de l'onboarding : 4 maximum, uniquement ce qui sert au « wow » avant le paywall. */

export type Option = { value: string; label: string; hint?: string };

export type Question = {
	key: "markets" | "style" | "struggles" | "badMonthLoss";
	title: string;
	subtitle: string;
	multiple: boolean;
	max?: number;
	options: Option[];
};

export const QUESTIONS: Question[] = [
	{
		key: "markets",
		title: "Sur quels marchés tu trades ?",
		subtitle: "Plusieurs choix possibles.",
		multiple: true,
		options: [
			{ value: "forex", label: "Forex" },
			{ value: "indices", label: "Indices" },
			{ value: "crypto", label: "Crypto" },
			{ value: "stocks", label: "Actions" },
			{ value: "commodities", label: "Matières premières" },
		],
	},
	{
		key: "style",
		title: "Quel est ton style ?",
		subtitle: "Ton coach adapte son analyse à ton rythme.",
		multiple: false,
		options: [
			{ value: "scalping", label: "Scalping", hint: "Quelques minutes" },
			{ value: "day_trading", label: "Day trading", hint: "Dans la journée" },
			{ value: "swing", label: "Swing", hint: "Plusieurs jours" },
		],
	},
	{
		key: "struggles",
		title: "Qu'est-ce qui te coûte le plus ?",
		subtitle: "Choisis-en 2 au maximum. Sois honnête, personne ne juge.",
		multiple: true,
		max: 2,
		options: [
			{ value: "revenge", label: "Revenge trading après une perte" },
			{ value: "fomo", label: "FOMO : entrer en retard" },
			{ value: "cut_winners", label: "Couper mes gains trop tôt" },
			{ value: "hold_losers", label: "Laisser courir mes pertes" },
			{ value: "overtrading", label: "Trop trader (overtrading)" },
			{ value: "no_plan", label: "Ne pas suivre mon plan" },
		],
	},
	{
		key: "badMonthLoss",
		title: "Sur un mois difficile, tu perds environ…",
		subtitle: "Ça permet de chiffrer ce que tes émotions te coûtent.",
		multiple: false,
		options: [
			{ value: "lt_200", label: "Moins de 200 €" },
			{ value: "200_1000", label: "Entre 200 et 1 000 €" },
			{ value: "1000_5000", label: "Entre 1 000 et 5 000 €" },
			{ value: "gt_5000", label: "Plus de 5 000 €" },
		],
	},
];

export const label = (key: Question["key"], value: string) =>
	QUESTIONS.find((q) => q.key === key)?.options.find((o) => o.value === value)
		?.label ?? value;

/** Libellés courts réutilisés dans le diagnostic (« on a remarqué… »). */
export const STRUGGLE_SHORT: Record<string, string> = {
	revenge: "le revenge trading",
	fomo: "le FOMO",
	cut_winners: "couper tes gains trop tôt",
	hold_losers: "laisser courir tes pertes",
	overtrading: "l'overtrading",
	no_plan: "sortir de ton plan",
};

export const STYLE_SHORT: Record<string, string> = {
	scalping: "Scalpeur",
	day_trading: "Day trader",
	swing: "Swing trader",
};

export const LOSS_UPPER: Record<string, string> = {
	lt_200: "200 €",
	"200_1000": "1 000 €",
	"1000_5000": "5 000 €",
	gt_5000: "plus de 5 000 €",
};
