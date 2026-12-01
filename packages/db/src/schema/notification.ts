import { defineRelationsPart } from "drizzle-orm";
import {
	boolean,
	index,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

import { id } from "./_common";
import { user } from "./auth";

/**
 * Notification in-app. Le type est une chaîne libre ("billing.payment_succeeded",
 * "ai.weekly_review_ready"…) ; la liste des types connus vit dans @journal-trading/notifications.
 */
export const notification = pgTable(
	"notification",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		type: text("type").notNull(),
		title: text("title").notNull(),
		body: text("body"),
		link: text("link"),
		data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
		readAt: timestamp("read_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [index("notification_user_created_idx").on(t.userId, t.createdAt)],
);

/** Préférences par type de notification et par canal. Absence de ligne = valeurs par défaut. */
export const notificationPreference = pgTable(
	"notification_preference",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		type: text("type").notNull(),
		inApp: boolean("in_app").default(true).notNull(),
		email: boolean("email").default(true).notNull(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.type] })],
);

export const notificationRelations = defineRelationsPart(
	{ user, notification },
	(r) => ({
		notification: {
			user: r.one.user({ from: r.notification.userId, to: r.user.id }),
		},
	}),
);
