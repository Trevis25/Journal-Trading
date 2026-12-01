import { defineRelationsPart } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uuid,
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

/**
 * Catalogue des offres affichées sur le paywall (ex. Essentiel, Pro, Elite).
 * Modifiable en base (bun run db:studio) sans redéployer.
 */
export const offer = pgTable("offer", {
	id: id(),
	slug: text("slug").notNull().unique(),
	name: text("name").notNull(),
	tagline: text("tagline"),
	features: jsonb("features").$type<string[]>().default([]).notNull(),
	/** Offre mise en avant sur le paywall. */
	highlighted: boolean("highlighted").default(false).notNull(),
	sortOrder: integer("sort_order").default(0).notNull(),
	active: boolean("active").default(true).notNull(),
	...timestamps(),
});

export const billingInterval = pgEnum("billing_interval", ["month", "year"]);

/** Un prix d'une offre, pour une période donnée, relié à un plan Whop. */
export const offerPrice = pgTable(
	"offer_price",
	{
		id: id(),
		offerId: uuid("offer_id")
			.notNull()
			.references(() => offer.id, { onDelete: "cascade" }),
		interval: billingInterval("interval").notNull(),
		/** Montant en centimes, TTC (Whop est merchant of record). */
		amountCents: integer("amount_cents").notNull(),
		currency: text("currency").default("EUR").notNull(),
		/** Plan Whop correspondant (préfixe plan_). Vide = pas encore achetable. */
		whopPlanId: text("whop_plan_id").unique(),
		active: boolean("active").default(true).notNull(),
		...timestamps(),
	},
	(t) => [index("offer_price_offer_idx").on(t.offerId)],
);

export const billingRelations = defineRelationsPart(
	{ user, subscription, offer, offerPrice },
	(r) => ({
		subscription: {
			user: r.one.user({ from: r.subscription.userId, to: r.user.id }),
		},
		offer: {
			prices: r.many.offerPrice({ from: r.offer.id, to: r.offerPrice.offerId }),
		},
		offerPrice: {
			offer: r.one.offer({ from: r.offerPrice.offerId, to: r.offer.id }),
		},
	}),
);
