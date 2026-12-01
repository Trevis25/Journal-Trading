import { defineRelationsPart } from "drizzle-orm";
import {
	date,
	index,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./_common";
import { user } from "./auth";

/**
 * Conversation avec le coach IA. Correspond à une session de l'Agents API d'OpenAI
 * (`openai_session_id`). On garde une copie des messages en base pour l'historique
 * et pour ne pas dépendre de la rétention côté OpenAI.
 */
export const aiConversation = pgTable(
	"ai_conversation",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		openaiSessionId: text("openai_session_id").unique(),
		title: text("title"),
		lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
		...timestamps(),
	},
	(t) => [index("ai_conversation_user_idx").on(t.userId, t.lastMessageAt)],
);

export const aiMessageRole = pgEnum("ai_message_role", [
	"user",
	"assistant",
	"tool",
]);

export const aiMessage = pgTable(
	"ai_message",
	{
		id: id(),
		conversationId: uuid("conversation_id")
			.notNull()
			.references(() => aiConversation.id, { onDelete: "cascade" }),
		role: aiMessageRole("role").notNull(),
		content: text("content").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [
		index("ai_message_conversation_idx").on(t.conversationId, t.createdAt),
	],
);

export const aiInsightKind = pgEnum("ai_insight_kind", [
	"weekly_review",
	"psych_profile",
	"pattern_alert",
]);

/** Analyses produites par l'agent en tâche de fond (bilan hebdo, profil psychologique…). */
export const aiInsight = pgTable(
	"ai_insight",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		kind: aiInsightKind("kind").notNull(),
		periodStart: date("period_start"),
		periodEnd: date("period_end"),
		summary: text("summary").notNull(),
		data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
		model: text("model").notNull(),
		...timestamps(),
	},
	(t) => [index("ai_insight_user_kind_idx").on(t.userId, t.kind, t.createdAt)],
);

export const aiRelations = defineRelationsPart(
	{ user, aiConversation, aiMessage, aiInsight },
	(r) => ({
		aiConversation: {
			user: r.one.user({ from: r.aiConversation.userId, to: r.user.id }),
			messages: r.many.aiMessage({
				from: r.aiConversation.id,
				to: r.aiMessage.conversationId,
			}),
		},
		aiMessage: {
			conversation: r.one.aiConversation({
				from: r.aiMessage.conversationId,
				to: r.aiConversation.id,
			}),
		},
		aiInsight: {
			user: r.one.user({ from: r.aiInsight.userId, to: r.user.id }),
		},
	}),
);
