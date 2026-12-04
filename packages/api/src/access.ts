import type { Database } from "@journal-trading/db";
import {
	ACCESS_GRANTING_STATUSES,
	offer,
	offerPrice,
	subscription,
} from "@journal-trading/db/schema/index";
import { and, desc, eq, inArray } from "drizzle-orm";

/**
 * Les deux offres. Essentiel montre ce que les émotions coûtent ; Pro donne
 * les outils pour arrêter de le payer (analyses, règles, prop firm, revue).
 */
export type Plan = "essentiel" | "pro";

/** Comptes de trading actifs (non archivés) autorisés en Essentiel. */
export const ESSENTIEL_MAX_ACCOUNTS = 1;

/** Plans fictifs du bouton « accès de test » (développement uniquement). */
export const DEV_VARIANTS = {
	essentiel: "dev_essentiel",
	pro: "dev_pro",
} as const;

/**
 * Offre d'un abonnement, d'après le plan Whop acheté. Tout ce qui n'est pas
 * clairement Essentiel donne Pro (ancienne offre, plan pas encore relié à une
 * offre, ancien accès de test) : on ne bride jamais un client qui paie.
 */
function planOf(variantId: string, offerSlug: string | null): Plan {
	if (variantId === DEV_VARIANTS.essentiel) return "essentiel";
	return offerSlug === "essentiel" ? "essentiel" : "pro";
}

/** Offre donnée par les abonnements actifs : la meilleure, ou null sans abonnement. */
export async function getPlan(
	db: Database,
	userId: string,
): Promise<Plan | null> {
	const active = await db
		.select({ variantId: subscription.whopVariantId, slug: offer.slug })
		.from(subscription)
		.leftJoin(offerPrice, eq(offerPrice.whopPlanId, subscription.whopVariantId))
		.leftJoin(offer, eq(offer.id, offerPrice.offerId))
		.where(
			and(
				eq(subscription.userId, userId),
				inArray(subscription.status, [...ACCESS_GRANTING_STATUSES]),
			),
		);
	if (active.length === 0) return null;
	return active.some((s) => planOf(s.variantId, s.slug) === "pro")
		? "pro"
		: "essentiel";
}

/** Abonnement le plus récent de l'utilisateur, droit d'accès et offre. */
export async function getAccess(db: Database, userId: string) {
	const [[current], plan] = await Promise.all([
		db
			.select()
			.from(subscription)
			.where(eq(subscription.userId, userId))
			.orderBy(desc(subscription.updatedAt))
			.limit(1),
		getPlan(db, userId),
	]);
	return { subscription: current ?? null, hasAccess: plan !== null, plan };
}

/** L'utilisateur a-t-il un abonnement actif (ou en essai), quelle que soit l'offre ? */
export async function hasPaidAccess(db: Database, userId: string) {
	return (await getPlan(db, userId)) !== null;
}
