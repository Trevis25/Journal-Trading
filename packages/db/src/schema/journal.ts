import { defineRelationsPart } from "drizzle-orm";
import {
	boolean,
	date,
	index,
	integer,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./_common";
import { user } from "./auth";
import { trade } from "./trading";

/** Journal quotidien : préparation, état d'esprit, bilan de la journée. */
export const journalEntry = pgTable(
	"journal_entry",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		day: date("day").notNull(),
		premarketPlan: text("premarket_plan"),
		review: text("review"),
		/** Humeur générale de 1 (très mauvaise) à 5 (excellente). */
		mood: integer("mood"),
		energy: integer("energy"),
		sleepHours: numeric("sleep_hours", { precision: 4, scale: 1 }),
		...timestamps(),
	},
	(t) => [uniqueIndex("journal_entry_user_day_uq").on(t.userId, t.day)],
);

/**
 * Revue de la semaine (du lundi au dimanche, dans le fuseau du trader).
 * Seules les réponses du trader sont stockées : le bilan chiffré est recalculé
 * à chaque lecture, comme les alertes des règles.
 */
export const weeklyReview = pgTable(
	"weekly_review",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Lundi de la semaine revue. */
		weekStart: date("week_start").notNull(),
		/** Note de discipline que le trader se donne, de 1 à 10. */
		rating: integer("rating"),
		wentWell: text("went_well"),
		costMe: text("cost_me"),
		/** Objectif qui valait pour cette semaine (fixé à la revue précédente), recopié. */
		objective: text("objective"),
		objectiveKept: text("objective_kept", { enum: ["yes", "partly", "no"] }),
		/** Objectif choisi pour la semaine suivante. */
		nextObjective: text("next_objective"),
		...timestamps(),
	},
	(t) => [uniqueIndex("weekly_review_user_week_uq").on(t.userId, t.weekStart)],
);

export const checkinPhase = pgEnum("checkin_phase", [
	"pre_trade",
	"during_trade",
	"post_trade",
]);

/**
 * Check-in psychologique : émotions déclarées avant, pendant ou après un trade.
 * C'est la matière première de l'analyse psychologique de l'agent IA.
 */
export const psychCheckin = pgTable(
	"psych_checkin",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		tradeId: uuid("trade_id").references(() => trade.id, {
			onDelete: "set null",
		}),
		phase: checkinPhase("phase").notNull(),
		/** Exemples : fomo, revenge, fear, greed, confident, calm, bored… */
		emotions: text("emotions").array().default([]).notNull(),
		/** Intensité émotionnelle de 1 à 10. */
		intensity: integer("intensity"),
		confidence: integer("confidence"),
		followedPlan: boolean("followed_plan"),
		note: text("note"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [
		index("psych_checkin_user_created_idx").on(t.userId, t.createdAt),
		index("psych_checkin_trade_idx").on(t.tradeId),
	],
);

export const journalRelations = defineRelationsPart(
	{ user, journalEntry, psychCheckin, trade },
	(r) => ({
		journalEntry: {
			user: r.one.user({ from: r.journalEntry.userId, to: r.user.id }),
		},
		psychCheckin: {
			user: r.one.user({ from: r.psychCheckin.userId, to: r.user.id }),
			trade: r.one.trade({ from: r.psychCheckin.tradeId, to: r.trade.id }),
		},
	}),
);
