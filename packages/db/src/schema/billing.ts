import { defineRelationsPart } from "drizzle-orm";
import {
	boolean,
	index,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./_common";
import { user } from "./auth";

/** Statuts d'un abonnement : copie exacte de `Whop.MembershipStatus` (@whop/sdk). */
export const subscriptionStatus = pgEnum("subscription_status", [
	"trialing",
	"active",
	"past_due",
	"completed",
	"canceled",
	"expired",
	"unresolved",
	"drafted",
	"canceling",
]);

/** Statuts qui donnent accès à l'application payante. */
export const ACCESS_GRANTING_STATUSES = [
	"trialing",
	"active",
	"canceling",
] as const;

/** Abonnement d'un utilisateur, synchronisé depuis les webhooks Whop. */
export const subscription = pgTable(
	"subscription",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		whopMembershipId: text("whop_membership_id").notNull().unique(),
		whopUserId: text("whop_user_id"),
		/** Plan Whop (`variant_id`, préfixe plan_). */
		whopVariantId: text("whop_variant_id").notNull(),
		status: subscriptionStatus("status").notNull(),
		currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
		cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
		...timestamps(),
	},
	(t) => [index("subscription_user_idx").on(t.userId)],
);

/**
 * Journal des webhooks reçus. L'id est l'en-tête `webhook-id` : la livraison est
 * « at least once », cette clé sert à ignorer les doublons.
 */
export const webhookEvent = pgTable(
	"webhook_event",
	{
		id: text("id").primaryKey(),
		provider: text("provider").notNull(),
		type: text("type").notNull(),
		payload: jsonb("payload").notNull(),
		receivedAt: timestamp("received_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
		processedAt: timestamp("processed_at", { withTimezone: true }),
		error: text("error"),
	},
	(t) => [index("webhook_event_type_idx").on(t.type)],
);

export const billingRelations = defineRelationsPart(
	{ user, subscription },
	(r) => ({
		subscription: {
			user: r.one.user({ from: r.subscription.userId, to: r.user.id }),
		},
	}),
);
