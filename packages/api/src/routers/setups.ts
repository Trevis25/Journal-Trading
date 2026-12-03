import type { Database } from "@journal-trading/db";
import { setup, trade, tradingAccount } from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import {
	computeSetupStats,
	followedOf,
	MAX_SETUPS,
	ownedSetup,
	type SetupRule,
	type SetupTrade,
	setupInput,
	withRuleIds,
} from "../setups";
import { scoreOf } from "./trades";

const byId = z.object({ id: z.uuid() });

const notFound = () =>
	new TRPCError({ code: "NOT_FOUND", message: "Stratégie introuvable." });

const num = (v: string | null) => (v === null ? null : Number(v));

/**
 * Recalcule le score des trades d'une stratégie dont les règles ont changé
 * (règle ajoutée ou retirée, stratégie supprimée).
 */
async function rescore(
	db: Database,
	userId: string,
	tradeIds: string[],
	rules: SetupRule[] | null,
) {
	if (tradeIds.length === 0) return;
	const rows = await db
		.select()
		.from(trade)
		.where(and(eq(trade.userId, userId), inArray(trade.id, tradeIds)));
	for (const t of rows) {
		const followed = followedOf(rules, t.rulesFollowed);
		const score = scoreOf(
			{
				...t,
				entryPrice: num(t.entryPrice),
				stopLoss: num(t.stopLoss),
				takeProfit: num(t.takeProfit),
				rMultiple: num(t.rMultiple),
			},
			followed.score,
		);
		await db
			.update(trade)
			.set({
				rulesFollowed: followed.ids,
				score: score.total,
				scoreDiscipline: score.parts.discipline?.score ?? null,
				scorePsychology: score.parts.psychology?.score ?? null,
				scoreExecution: score.parts.execution?.score ?? null,
			})
			.where(eq(trade.id, t.id));
	}
}

async function tradeIdsOf(db: Database, userId: string, setupId: string) {
	const rows = await db
		.select({ id: trade.id })
		.from(trade)
		.where(and(eq(trade.userId, userId), eq(trade.setupId, setupId)));
	return rows.map((r) => r.id);
}

export const setupsRouter = router({
	/** Stratégies du trader avec leur bilan (tous comptes, tout l'historique). */
	list: paidProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		const [setups, trades] = await Promise.all([
			ctx.db
				.select()
				.from(setup)
				.where(eq(setup.userId, userId))
				.orderBy(sql`${setup.archivedAt} is not null`, asc(setup.createdAt)),
			ctx.db
				.select({
					setupId: trade.setupId,
					status: trade.status,
					pnl: trade.pnl,
					r: trade.rMultiple,
					rulesFollowed: trade.rulesFollowed,
					currency: tradingAccount.currency,
				})
				.from(trade)
				.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
				.where(and(eq(trade.userId, userId), isNotNull(trade.setupId))),
		]);
		const bySetup = new Map<string, SetupTrade[]>();
		for (const t of trades) {
			if (!t.setupId) continue;
			const list = bySetup.get(t.setupId) ?? [];
			list.push({
				closed: t.status === "closed",
				pnl: num(t.pnl),
				r: num(t.r),
				currency: t.currency,
				rulesFollowed: t.rulesFollowed,
			});
			bySetup.set(t.setupId, list);
		}
		return setups.map((s) => ({
			id: s.id,
			name: s.name,
			description: s.description,
			rules: s.rules,
			archived: s.archivedAt !== null,
			stats: computeSetupStats(s.rules, bySetup.get(s.id) ?? []),
		}));
	}),

	/** Pour le formulaire de trade et les filtres : sans statistiques. */
	options: paidProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: setup.id,
				name: setup.name,
				rules: setup.rules,
				archivedAt: setup.archivedAt,
			})
			.from(setup)
			.where(eq(setup.userId, ctx.session.user.id))
			.orderBy(asc(setup.name));
		return rows.map(({ archivedAt, ...s }) => ({
			...s,
			archived: archivedAt !== null,
		}));
	}),

	create: paidProcedure.input(setupInput).mutation(async ({ ctx, input }) => {
		const userId = ctx.session.user.id;
		const [existing] = await ctx.db
			.select({ n: count() })
			.from(setup)
			.where(eq(setup.userId, userId));
		if ((existing?.n ?? 0) >= MAX_SETUPS)
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: `${MAX_SETUPS} stratégies maximum : archive ou supprime celles que tu n'utilises plus.`,
			});
		const [row] = await ctx.db
			.insert(setup)
			.values({
				userId,
				name: input.name,
				description: input.description || null,
				rules: withRuleIds(input.rules),
			})
			.returning({ id: setup.id });
		if (!row) throw notFound();
		return row;
	}),

	update: paidProcedure
		.input(z.intersection(setupInput, byId))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const owned = await ownedSetup(ctx.db, userId, input.id);
			if (!owned) throw notFound();
			const rules = withRuleIds(input.rules, owned.rules);
			await ctx.db
				.update(setup)
				.set({
					name: input.name,
					description: input.description || null,
					rules,
				})
				.where(and(eq(setup.id, input.id), eq(setup.userId, userId)));
			// Une règle ajoutée ou retirée change le score des trades de la stratégie.
			const same =
				rules.length === owned.rules.length &&
				rules.every((r, i) => r.id === owned.rules[i]?.id);
			if (!same)
				await rescore(
					ctx.db,
					userId,
					await tradeIdsOf(ctx.db, userId, input.id),
					rules,
				);
			return { id: input.id };
		}),

	setArchived: paidProcedure
		.input(z.object({ id: z.uuid(), archived: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(setup)
				.set({ archivedAt: input.archived ? new Date() : null })
				.where(
					and(eq(setup.id, input.id), eq(setup.userId, ctx.session.user.id)),
				)
				.returning({ id: setup.id });
			if (!row) throw notFound();
			return row;
		}),

	/** Supprime la stratégie : ses trades restent, sans stratégie. */
	remove: paidProcedure.input(byId).mutation(async ({ ctx, input }) => {
		const userId = ctx.session.user.id;
		const ids = await tradeIdsOf(ctx.db, userId, input.id);
		const [row] = await ctx.db
			.delete(setup)
			.where(and(eq(setup.id, input.id), eq(setup.userId, userId)))
			.returning({ id: setup.id });
		if (!row) throw notFound();
		await rescore(ctx.db, userId, ids, null);
		return row;
	}),
});
