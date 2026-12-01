import {
	accountKind,
	trade,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import { CURRENCIES, round2 } from "../trading";

/** Garde-fou contre les abus : largement assez pour un trader. */
const MAX_ACCOUNTS = 50;

const accountInput = z.object({
	name: z.string().trim().min(1, "Donne un nom au compte.").max(60),
	kind: z.enum(accountKind.enumValues),
	broker: z.string().trim().max(60).nullable(),
	currency: z.enum(CURRENCIES),
	initialBalance: z.number().finite().min(0).max(1e12),
});

const toRow = (input: z.infer<typeof accountInput>) => ({
	name: input.name,
	kind: input.kind,
	broker: input.broker || null,
	currency: input.currency,
	initialBalance: input.initialBalance.toFixed(2),
});

const byId = z.object({ id: z.uuid() });

const notFound = () =>
	new TRPCError({ code: "NOT_FOUND", message: "Compte introuvable." });

export const accountsRouter = router({
	/** Comptes de l'utilisateur avec leur solde (capital de départ + résultats clôturés). */
	list: paidProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: tradingAccount.id,
				name: tradingAccount.name,
				kind: tradingAccount.kind,
				broker: tradingAccount.broker,
				currency: tradingAccount.currency,
				initialBalance: sql<number>`${tradingAccount.initialBalance}::float8`,
				archived: sql<boolean>`${tradingAccount.archivedAt} is not null`,
				tradeCount: sql<number>`count(${trade.id})::int`,
				netPnl: sql<number>`coalesce(sum(${trade.pnl}) filter (where ${trade.status} = 'closed'), 0)::float8`,
			})
			.from(tradingAccount)
			.leftJoin(trade, eq(trade.accountId, tradingAccount.id))
			.where(eq(tradingAccount.userId, ctx.session.user.id))
			.groupBy(tradingAccount.id)
			.orderBy(
				sql`${tradingAccount.archivedAt} is not null`,
				asc(tradingAccount.createdAt),
			);
		return rows.map((r) => ({
			...r,
			netPnl: round2(r.netPnl),
			balance: round2(r.initialBalance + r.netPnl),
		}));
	}),

	create: paidProcedure.input(accountInput).mutation(async ({ ctx, input }) => {
		const userId = ctx.session.user.id;
		const [existing] = await ctx.db
			.select({ n: count() })
			.from(tradingAccount)
			.where(eq(tradingAccount.userId, userId));
		if ((existing?.n ?? 0) >= MAX_ACCOUNTS) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: `Tu as atteint la limite de ${MAX_ACCOUNTS} comptes.`,
			});
		}
		const [row] = await ctx.db
			.insert(tradingAccount)
			.values({ userId, ...toRow(input) })
			.returning({ id: tradingAccount.id });
		return row;
	}),

	update: paidProcedure
		.input(accountInput.extend(byId.shape))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(tradingAccount)
				.set(toRow(input))
				.where(
					and(
						eq(tradingAccount.id, input.id),
						eq(tradingAccount.userId, ctx.session.user.id),
					),
				)
				.returning({ id: tradingAccount.id });
			if (!row) throw notFound();
			return row;
		}),

	/** Un compte archivé n'est plus proposé à la saisie, mais ses trades restent dans les stats. */
	setArchived: paidProcedure
		.input(byId.extend({ archived: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(tradingAccount)
				.set({ archivedAt: input.archived ? new Date() : null })
				.where(
					and(
						eq(tradingAccount.id, input.id),
						eq(tradingAccount.userId, ctx.session.user.id),
					),
				)
				.returning({ id: tradingAccount.id });
			if (!row) throw notFound();
			return row;
		}),

	/** Supprime le compte et tous ses trades (cascade). */
	remove: paidProcedure.input(byId).mutation(async ({ ctx, input }) => {
		const [row] = await ctx.db
			.delete(tradingAccount)
			.where(
				and(
					eq(tradingAccount.id, input.id),
					eq(tradingAccount.userId, ctx.session.user.id),
				),
			)
			.returning({ id: tradingAccount.id });
		if (!row) throw notFound();
		return row;
	}),
});
