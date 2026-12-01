/**
 * Identité du produit, en un seul endroit.
 * Nom provisoire : à remplacer dès que le nom et le domaine sont choisis.
 */
export const site = {
	name: "Journal Trading",
	url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001").replace(
		/\/$/,
		"",
	),
	promise: "Arrête de perdre de l'argent à cause de tes émotions.",
	description:
		"Ton coach IA analyse chacun de tes trades et te montre précisément quand le FOMO, la peur ou la vengeance vident ton compte.",
	cta: "Voir ce que mes émotions me coûtent",
} as const;
