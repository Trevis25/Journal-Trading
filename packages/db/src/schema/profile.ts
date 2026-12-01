import { defineRelationsPart } from "drizzle-orm";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { timestamps } from "./_common";
import { user } from "./auth";

/**
 * Profil de trader rempli pendant l'onboarding (3-4 questions, avant le paywall).
 * Stocké tel quel, sans traitement coûteux : le vrai calcul part après paiement.
 */
export const traderProfile = pgTable("trader_profile", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	/** Marchés tradés : forex, indices, crypto, stocks, commodities. */
	markets: text("markets").array().default([]).notNull(),
	/** Style : scalping, day_trading, swing. */
	style: text("style"),
	/** Pièges qui coûtent le plus : revenge, fomo, cut_winners, hold_losers, overtrading, no_plan. */
	struggles: text("struggles").array().default([]).notNull(),
	/** Ordre de grandeur des pertes sur un mois difficile : lt_200, 200_1000, 1000_5000, gt_5000. */
	badMonthLoss: text("bad_month_loss"),
	completedAt: timestamp("completed_at", { withTimezone: true }),
	...timestamps(),
});

export const profileRelations = defineRelationsPart(
	{ user, traderProfile },
	(r) => ({
		traderProfile: {
			user: r.one.user({ from: r.traderProfile.userId, to: r.user.id }),
		},
	}),
);
