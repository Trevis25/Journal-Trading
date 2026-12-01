import {
	journalEntry,
	trade,
	traderProfile,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import { EMOTION_BEFORE_INFO, type EmotionBefore } from "../score";
import { timezone, tradeDay, tradeMoment } from "../trading";

const scale = z.number().int().min(1).max(5).nullable();
const text = z.string().trim().max(5000).nullable();

const entryInput = z.object({
	day: z.iso.date(),
	premarketPlan: text,
	review: text,
	mood: scale,
	energy: scale,
	sleepHours: z.number().min(0).max(24).nullable(),
});

type FlagSource = {
	pnl: number | null;
	emotionBefore: EmotionBefore | null;
	score: number | null;
	followedPlan: boolean | null;
	stopPlaced: boolean | null;
	sizeRespected: boolean | null;
	exitAsPlanned: boolean | null;
};

/** Pourquoi un trade perdant a coûté de l'argent, d'après son check-in. */
function lossReasons(t: FlagSource) {
	if (t.pnl === null || t.pnl >= 0) return [];
	const reasons: string[] = [];
	const emotion = t.emotionBefore ? EMOTION_BEFORE_INFO[t.emotionBefore] : null;
	if (emotion?.reason) reasons.push(emotion.reason);
	if (t.followedPlan === false) reasons.push("plan non suivi");
	if (t.stopPlaced === false) reasons.push("pas de stop");
	if (t.sizeRespected === false) reasons.push("taille non respectée");
	if (t.exitAsPlanned === false) reasons.push("sortie non prévue");
	if (t.score !== null && t.score < 50) reasons.push(`score ${t.score}/100`);
	if (t.emotionBefore === null) reasons.push("check-in non rempli");
	return reasons;
}

export const journalRouter = router({
	/** Une journée : l'entrée du journal, les trades du jour et le piège n°1 du trader. */
	day: paidProcedure
		.input(z.object({ day: z.iso.date(), tz: timezone }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const day = tradeDay(input.tz);
			const [[entry], trades, [profile]] = await Promise.all([
				ctx.db
					.select()
					.from(journalEntry)
					.where(
						and(
							eq(journalEntry.userId, userId),
							eq(journalEntry.day, input.day),
						),
					),
				ctx.db
					.select({
						id: trade.id,
						symbol: trade.symbol,
						side: trade.side,
						status: trade.status,
						pnl: sql<number | null>`${trade.pnl}::float8`,
						currency: tradingAccount.currency,
						emotionBefore: trade.emotionBefore,
						score: trade.score,
						followedPlan: trade.followedPlan,
						stopPlaced: trade.stopPlaced,
						sizeRespected: trade.sizeRespected,
						exitAsPlanned: trade.exitAsPlanned,
					})
					.from(trade)
					.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
					.where(
						and(eq(trade.userId, userId), sql`${day} = ${input.day}::date`),
					)
					.orderBy(asc(tradeMoment)),
				ctx.db
					.select({ struggles: traderProfile.struggles })
					.from(traderProfile)
					.where(eq(traderProfile.userId, userId)),
			]);

			return {
				entry: entry
					? {
							premarketPlan: entry.premarketPlan,
							review: entry.review,
							mood: entry.mood,
							energy: entry.energy,
							sleepHours:
								entry.sleepHours === null ? null : Number(entry.sleepHours),
						}
					: null,
				trades: trades.map((t) => ({ ...t, reasons: lossReasons(t) })),
				/** Pièges déclarés à l'onboarding (le premier est le piège n°1). */
				struggles: profile?.struggles ?? [],
			};
		}),

	/** Enregistre la journée (création ou mise à jour). */
	save: paidProcedure.input(entryInput).mutation(async ({ ctx, input }) => {
		const values = {
			premarketPlan: input.premarketPlan || null,
			review: input.review || null,
			mood: input.mood,
			energy: input.energy,
			sleepHours: input.sleepHours === null ? null : String(input.sleepHours),
		};
		await ctx.db
			.insert(journalEntry)
			.values({ userId: ctx.session.user.id, day: input.day, ...values })
			.onConflictDoUpdate({
				target: [journalEntry.userId, journalEntry.day],
				set: values,
			});
		return { ok: true };
	}),

	/** Dernières journées remplies, de la plus récente à la plus ancienne. */
	recent: paidProcedure
		.input(z.object({ limit: z.number().int().min(1).max(60).default(14) }))
		.query(({ ctx, input }) =>
			ctx.db
				.select({
					day: journalEntry.day,
					mood: journalEntry.mood,
					energy: journalEntry.energy,
					review: sql<string | null>`left(${journalEntry.review}, 140)`,
				})
				.from(journalEntry)
				.where(eq(journalEntry.userId, ctx.session.user.id))
				.orderBy(desc(journalEntry.day))
				.limit(input.limit),
		),
});
