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
		"Chaque trade, chaque émotion, chaque règle enfreinte : ton journal chiffre ce que le revenge trading, le FOMO et l'overtrading te coûtent, puis t'aide à arrêter.",
	cta: "Créer mon compte",
} as const;
