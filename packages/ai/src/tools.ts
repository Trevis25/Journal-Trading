/**
 * Outils (function tools) que l'agent peut appeler. Ils s'exécutent dans NOTRE serveur,
 * toujours filtrés sur l'utilisateur courant : l'agent ne voit jamais les données
 * d'un autre utilisateur.
 */
import type { Database } from "@journal-trading/db";
import {
	journalEntry,
	psychCheckin,
	trade,
} from "@journal-trading/db/schema/index";
import { and, desc, eq, gte } from "drizzle-orm";
import { zodResponsesFunction } from "openai/helpers/zod";
import { functionTool } from "openai/lib/beta/agents/function-tool";
import { z } from "zod";

const daysAgo = (days: number) =>
	new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const periodSchema = z.object({
	days: z.number().int().min(1).max(365).describe("Nombre de jours à remonter"),
});

export function createCoachTools(ctx: { db: Database; userId: string }) {
	const { db, userId } = ctx;

	return [
		functionTool(
			zodResponsesFunction({
				name: "get_recent_trades",
				description:
					"Liste les trades de l'utilisateur sur la période (résultat, R, setup, notes).",
				parameters: periodSchema,
				function: ({ days }) =>
					db
						.select()
						.from(trade)
						.where(
							and(eq(trade.userId, userId), gte(trade.openedAt, daysAgo(days))),
						)
						.orderBy(desc(trade.openedAt))
						.limit(200),
			}),
		),
		functionTool(
			zodResponsesFunction({
				name: "get_psych_checkins",
				description:
					"Émotions déclarées avant, pendant et après les trades sur la période.",
				parameters: periodSchema,
				function: ({ days }) =>
					db
						.select()
						.from(psychCheckin)
						.where(
							and(
								eq(psychCheckin.userId, userId),
								gte(psychCheckin.createdAt, daysAgo(days)),
							),
						)
						.orderBy(desc(psychCheckin.createdAt))
						.limit(300),
			}),
		),
		functionTool(
			zodResponsesFunction({
				name: "get_journal_entries",
				description:
					"Journal quotidien : plan pré-marché, bilan, humeur, énergie, sommeil.",
				parameters: periodSchema,
				function: ({ days }) =>
					db
						.select()
						.from(journalEntry)
						.where(
							and(
								eq(journalEntry.userId, userId),
								gte(journalEntry.createdAt, daysAgo(days)),
							),
						)
						.orderBy(desc(journalEntry.day))
						.limit(120),
			}),
		),
	];
}

export type CoachTools = ReturnType<typeof createCoachTools>;
