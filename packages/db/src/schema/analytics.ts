import { defineRelationsPart } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { id } from "./_common";
import { user } from "./auth";

/**
 * Suivi du parcours (entonnoir landing → inscription → onboarding → paywall → paiement).
 *
 * - Avant l'inscription : événements anonymes (user_id vide), sans cookie ni
 *   identifiant de visiteur : on compte, on ne suit personne.
 * - Après l'inscription : événements rattachés au compte, pour voir le parcours de
 *   chaque inscrit et pourquoi il n'a pas payé. Supprimés avec le compte.
 *
 * Aucune adresse IP n'est stockée. Les noms d'événements autorisés sont dans
 * packages/api/src/analytics.ts.
 */
export const funnelEvent = pgTable(
	"funnel_event",
	{
		id: id(),
		at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
		name: text("name").notNull(),
		userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
		/** Page où l'événement a eu lieu (sans paramètres). */
		path: text("path"),
		/** Provenance : google, instagram, tiktok, direct… */
		source: text("source"),
		/** mobile ou desktop, déduit du navigateur. */
		device: text("device"),
		props: jsonb("props")
			.$type<Record<string, string | number | boolean>>()
			.default({})
			.notNull(),
	},
	(t) => [
		index("funnel_event_at_idx").on(t.at),
		index("funnel_event_name_at_idx").on(t.name, t.at),
		index("funnel_event_user_idx").on(t.userId, t.at),
	],
);

export const analyticsRelations = defineRelationsPart(
	{ user, funnelEvent },
	(r) => ({
		funnelEvent: {
			user: r.one.user({ from: r.funnelEvent.userId, to: r.user.id }),
		},
	}),
);
