/**
 * Catalogue d'offres du paywall : ce fichier fait foi. Lancer : `bun run db:seed`.
 *
 * Pour changer une offre, modifier OFFERS ci-dessous puis relancer la commande :
 * - nom, phrase, avantages, mise en avant et ordre sont mis à jour en base ;
 * - une offre retirée de la liste est masquée du paywall, pas supprimée : ses
 *   abonnés gardent leur accès ;
 * - un prix n'est changé que s'il n'est pas encore relié à un plan Whop. Une fois
 *   relié, il se change d'abord côté Whop (le script prévient s'il diffère).
 *
 * Ne pas renommer un `slug` : c'est lui qui décide de l'offre (Essentiel ou Pro)
 * dans packages/api/src/access.ts.
 *
 * ⚠️ Prix PROVISOIRES. Les `whopPlanId` sont à renseigner ensuite (un plan Whop
 * par prix), par exemple via `bun run db:studio`, sinon le bouton de paiement
 * reste désactivé.
 */
import "varlock/auto-load";

import { and, eq, notInArray } from "drizzle-orm";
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

/**
 * Deux offres (décidé le 2026-12-04). Essentiel montre ce que les émotions
 * coûtent ; Pro donne les outils pour arrêter de le payer. Ce que chaque offre
 * débloque est vérifié côté serveur (packages/api/src/access.ts) : garder ces
 * textes alignés.
 */
const OFFERS: SeedOffer[] = [
	{
		slug: "essentiel",
		name: "Essentiel",
		tagline: "Pour voir enfin ce que tes émotions te coûtent.",
		features: [
			"Journal de trading illimité",
			"Import MetaTrader, cTrader, TopstepX et CSV",
			"Check-in émotionnel et score sur 100",
			"Le coût de chaque émotion, chiffré",
			"Stratégies et modèles prêts à adapter",
			"1 compte de trading actif",
		],
		monthly: 1900,
		yearly: 19000,
	},
	{
		slug: "pro",
		name: "Pro",
		tagline: "Pour arrêter de payer tes émotions, semaine après semaine.",
		features: [
			"Tout Essentiel, avec des comptes illimités",
			"Analyses : tes schémas coûteux et « Et si… »",
			"Règles personnelles et alertes en direct",
			"Suivi de challenge prop firm",
			"Revue de la semaine guidée",
		],
		highlighted: true,
		monthly: 3900,
		yearly: 39000,
	},
];

const db = drizzle(ENV.DATABASE_URL);

const euros = (cents: number) => `${(cents / 100).toLocaleString("fr-FR")} €`;

for (const [index, o] of OFFERS.entries()) {
	const texts = {
		name: o.name,
		tagline: o.tagline,
		features: o.features,
		highlighted: o.highlighted ?? false,
		sortOrder: index,
		active: true,
	};
	const [existing] = await db
		.select({ id: offer.id })
		.from(offer)
		.where(eq(offer.slug, o.slug));

	if (!existing) {
		const [created] = await db
			.insert(offer)
			.values({ slug: o.slug, ...texts })
			.returning({ id: offer.id });
		if (!created) throw new Error(`Création de l'offre ${o.slug} impossible`);
		await db.insert(offerPrice).values([
			{ offerId: created.id, interval: "month", amountCents: o.monthly },
			{ offerId: created.id, interval: "year", amountCents: o.yearly },
		]);
		console.log(`+ ${o.name} créée (mensuel + annuel)`);
		continue;
	}

	await db.update(offer).set(texts).where(eq(offer.id, existing.id));
	console.log(`~ ${o.name} mise à jour`);

	const prices = await db
		.select()
		.from(offerPrice)
		.where(
			and(eq(offerPrice.offerId, existing.id), eq(offerPrice.active, true)),
		);
	for (const [interval, amount] of [
		["month", o.monthly],
		["year", o.yearly],
	] as const) {
		const label = interval === "month" ? "mensuel" : "annuel";
		const price = prices.find((p) => p.interval === interval);
		if (!price) {
			await db
				.insert(offerPrice)
				.values({ offerId: existing.id, interval, amountCents: amount });
			console.log(`  + prix ${label} ajouté : ${euros(amount)}`);
		} else if (price.amountCents === amount) {
			// Rien à faire.
		} else if (price.whopPlanId) {
			console.warn(
				`  ! prix ${label} : ${euros(price.amountCents)} en base, ${euros(amount)} ici. Il est relié à un plan Whop : change d'abord le prix côté Whop, puis en base (db:studio).`,
			);
		} else {
			await db
				.update(offerPrice)
				.set({ amountCents: amount })
				.where(eq(offerPrice.id, price.id));
			console.log(
				`  ~ prix ${label} : ${euros(price.amountCents)} → ${euros(amount)}`,
			);
		}
	}
}

// Offres retirées de la liste : masquées du paywall, gardées pour leurs abonnés.
const hidden = await db
	.update(offer)
	.set({ active: false })
	.where(
		and(
			eq(offer.active, true),
			notInArray(
				offer.slug,
				OFFERS.map((o) => o.slug),
			),
		),
	)
	.returning({ name: offer.name });
for (const h of hidden) console.log(`- ${h.name} masquée du paywall`);

await db.$client.end();
