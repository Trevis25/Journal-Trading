/**
 * Remplit le catalogue d'offres du paywall. Lancer : `bun run db:seed`.
 * Idempotent : une offre déjà présente (même slug) n'est pas modifiée.
 *
 * ⚠️ Noms, prix et contenus PROVISOIRES : à remplacer par les vraies offres.
 * Les `whopPlanId` sont à renseigner ensuite (un plan Whop par prix), par exemple
 * via `bun run db:studio`, sinon le bouton de paiement reste désactivé.
 */
import "varlock/auto-load";

import { drizzle } from "drizzle-orm/node-postgres";

import { ENV } from "./env";
import { offer, offerPrice } from "./schema";

type SeedOffer = {
	slug: string;
	name: string;
	tagline: string;
	features: string[];
	highlighted?: boolean;
	/** Prix en centimes TTC. Annuel ≈ 10 × mensuel (2 mois offerts). */
	monthly: number;
	yearly: number;
};

const OFFERS: SeedOffer[] = [
	{
		slug: "essentiel",
		name: "Essentiel",
		tagline: "Pour voir enfin ce que tes émotions te coûtent.",
		features: [
			"Journal de trading illimité",
			"Check-ins émotionnels en 10 secondes",
			"Coût de chaque émotion en euros",
			"Coach IA : 20 messages par mois",
		],
		monthly: 1900,
		yearly: 19000,
	},
	{
		slug: "pro",
		name: "Pro",
		tagline: "Pour corriger tes schémas, semaine après semaine.",
		features: [
			"Tout Essentiel",
			"Coach IA : 200 messages par mois",
			"Bilan psychologique hebdomadaire",
			"Alertes avant le trade de trop",
		],
		highlighted: true,
		monthly: 3900,
		yearly: 39000,
	},
	{
		slug: "elite",
		name: "Elite",
		tagline: "Pour les traders qui veulent un suivi rapproché.",
		features: [
			"Tout Pro",
			"Coach IA sans limite raisonnable",
			"Analyse approfondie mensuelle",
			"Support prioritaire",
		],
		monthly: 7900,
		yearly: 79000,
	},
];

const db = drizzle(ENV.DATABASE_URL);

for (const [index, o] of OFFERS.entries()) {
	const [created] = await db
		.insert(offer)
		.values({
			slug: o.slug,
			name: o.name,
			tagline: o.tagline,
			features: o.features,
			highlighted: o.highlighted ?? false,
			sortOrder: index,
		})
		.onConflictDoNothing({ target: offer.slug })
		.returning({ id: offer.id });

	if (!created) {
		console.log(`= ${o.name} existe déjà, ignorée`);
		continue;
	}
	await db.insert(offerPrice).values([
		{ offerId: created.id, interval: "month", amountCents: o.monthly },
		{ offerId: created.id, interval: "year", amountCents: o.yearly },
	]);
	console.log(`+ ${o.name} créée (mensuel + annuel)`);
}

await db.$client.end();
