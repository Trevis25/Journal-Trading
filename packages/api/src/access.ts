import type { Database } from "@journal-trading/db";
import {
	ACCESS_GRANTING_STATUSES,
	subscription,
} from "@journal-trading/db/schema/index";
import { and, desc, eq, inArray } from "drizzle-orm";

/** Abonnement le plus récent de l'utilisateur et droit d'accès à l'application payante. */
export async function getAccess(db: Database, userId: string) {
	const [current] = await db
		.select()
		.from(subscription)
		.where(eq(subscription.userId, userId))
		.orderBy(desc(subscription.updatedAt))
		.limit(1);
	const [active] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				inArray(subscription.status, [...ACCESS_GRANTING_STATUSES]),
			),
		)
		.limit(1);
	return { subscription: current ?? null, hasAccess: !!active };
}

/** L'utilisateur a-t-il un abonnement actif (ou en essai) ? */
export async function hasPaidAccess(db: Database, userId: string) {
	const [active] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				inArray(subscription.status, [...ACCESS_GRANTING_STATUSES]),
			),
		)
		.limit(1);
	return !!active;
}
