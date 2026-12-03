import type { Database } from "@journal-trading/db";
import { trade, weeklyReview } from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import {
	addDays,
	computeWeek,
	dueWeek,
	localDay,
	objectiveIdeas,
	reviewInput,
	reviewStreak,
	weekStartOf,
} from "../review";
import { scope, timezone, tradeDay } from "../trading";
import { loadInsightTrades } from "./stats";

const HISTORY = 12;

/** Revues du trader, de la plus récente à la plus ancienne. */
function loadReviews(db: Database, userId: string) {
	return db
		.select({
			weekStart: sql<string>`${weeklyReview.weekStart}::text`,
			rating: weeklyReview.rating,
			wentWell: weeklyReview.wentWell,
			costMe: weeklyReview.costMe,
			objective: weeklyReview.objective,
			objectiveKept: weeklyReview.objectiveKept,
			nextObjective: weeklyReview.nextObjective,
		})
		.from(weeklyReview)
		.where(eq(weeklyReview.userId, userId))
		.orderBy(desc(weeklyReview.weekStart));
}

/** Lundis des semaines où le trader a clôturé au moins un trade (tous comptes). */
async function tradedWeeks(db: Database, userId: string, tz: string) {
	const rows = await db
		.select({
			week: sql<string>`date_trunc('week', ${tradeDay(tz)})::date::text`,
		})
		.from(trade)
		.where(
			and(
				eq(trade.userId, userId),
				eq(trade.status, "closed"),
				isNotNull(trade.pnl),
			),
		)
		// group by 1 : le fuseau est un paramètre (voir stats.calendar).
		.groupBy(sql`1`);
	return new Set(rows.map((r) => r.week));
}

type ReviewRow = Awaited<ReturnType<typeof loadReviews>>[number];

/** Objectif qui vaut pour cette semaine : fixé à la revue de la semaine d'avant. */
function objectiveOf(reviews: ReviewRow[], week: string) {
	const own = reviews.find((r) => r.weekStart === week);
	const before = reviews.find((r) => r.weekStart === addDays(week, -7));
	return own?.objective ?? before?.nextObjective ?? null;
}

export const reviewRouter = router({
	/**
	 * Une semaine : son bilan chiffré (recalculé), les réponses du trader,
	 * l'objectif qui valait pour elle, la série et les revues passées.
	 * Sans `week` : la semaine à revoir maintenant.
	 */
	week: paidProcedure
		.input(z.object({ scope, tz: timezone, week: z.iso.date().optional() }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const today = localDay(input.tz);
			const current = weekStartOf(today);
			const [reviews, traded] = await Promise.all([
				loadReviews(ctx.db, userId),
				tradedWeeks(ctx.db, userId, input.tz),
			]);
			const reviewed = new Set(reviews.map((r) => r.weekStart));
			// Par défaut : la semaine passée tant qu'elle reste à revoir, sinon celle en cours.
			const due = dueWeek(today);
			const byDefault = traded.has(due) && !reviewed.has(due) ? due : current;
			let week = input.week ? weekStartOf(input.week) : byDefault;
			if (week > current) week = current;
			const previous = addDays(week, -7);
			const day = tradeDay(input.tz);

			const loaded = await loadInsightTrades(ctx.db, userId, input.tz, {
				scope: input.scope,
				where: and(
					sql`${day} >= ${previous}::date`,
					sql`${day} <= ${addDays(week, 6)}::date`,
				),
				withRules: true,
				// Deux jours de marge : pauses et limites à cheval sur minuit.
				rulesSince: new Date(`${addDays(previous, -2)}T00:00:00Z`),
			});
			const review = reviews.find((r) => r.weekStart === week) ?? null;

			return {
				week: {
					start: week,
					end: addDays(week, 6),
					/** Semaine en cours (pas encore terminée). */
					current: week === current,
					/** Semaine ouverte sans choix : celle à revoir, sinon celle en cours. */
					byDefault,
				},
				currency:
					loaded.currency ??
					("currency" in input.scope ? input.scope.currency : "USD"),
				report: computeWeek(loaded.trades, week, {
					hasRules: loaded.hasRules,
				}),
				ideas: objectiveIdeas(loaded.trades, week),
				objective: objectiveOf(reviews, week),
				review,
				streak: reviewStreak(reviewed, traded, today),
				history: reviews.slice(0, HISTORY).map((r) => ({
					weekStart: r.weekStart,
					rating: r.rating,
					objective: r.objective,
					objectiveKept: r.objectiveKept,
				})),
			};
		}),

	/** Enregistre la revue d'une semaine (création ou mise à jour). */
	save: paidProcedure
		.input(reviewInput.extend({ tz: timezone }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const week = weekStartOf(input.week);
			if (week > weekStartOf(localDay(input.tz)))
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Cette semaine n'a pas encore commencé.",
				});
			const objective = objectiveOf(await loadReviews(ctx.db, userId), week);
			const values = {
				rating: input.rating,
				wentWell: input.wentWell || null,
				costMe: input.costMe || null,
				objective,
				objectiveKept: objective ? input.objectiveKept : null,
				nextObjective: input.nextObjective || null,
			};
			await ctx.db
				.insert(weeklyReview)
				.values({ userId, weekStart: week, ...values })
				.onConflictDoUpdate({
					target: [weeklyReview.userId, weeklyReview.weekStart],
					set: values,
				});
			return { ok: true };
		}),

	/**
	 * Pour le tableau de bord et le journal : la semaine à revoir (si elle a des
	 * trades et pas encore de revue), l'objectif de la semaine et la série.
	 */
	status: paidProcedure
		.input(z.object({ tz: timezone }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const today = localDay(input.tz);
			const [reviews, traded] = await Promise.all([
				loadReviews(ctx.db, userId),
				tradedWeeks(ctx.db, userId, input.tz),
			]);
			const reviewed = new Set(reviews.map((r) => r.weekStart));
			const due = dueWeek(today);
			return {
				dueWeek: traded.has(due) && !reviewed.has(due) ? due : null,
				objective: objectiveOf(reviews, weekStartOf(today)),
				streak: reviewStreak(reviewed, traded, today),
			};
		}),
});
