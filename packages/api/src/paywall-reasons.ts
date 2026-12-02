/**
 * Réponses proposées à « Qu'est-ce qui te retient ? » sur le paywall.
 * Fichier sans dépendance : importé par le navigateur et par le serveur.
 */
export const PAYWALL_REASONS = {
	price: "C'est trop cher pour moi",
	not_convinced: "Je ne suis pas encore convaincu",
	try_first: "Je veux d'abord essayer",
	no_time: "Je n'ai pas le temps de tenir un journal",
	other: "Autre chose",
} as const;

export type PaywallReason = keyof typeof PAYWALL_REASONS;
