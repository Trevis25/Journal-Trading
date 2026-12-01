import {
	assetClass,
	trade,
	tradeSide,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { z } from "zod";

import type { Context } from "../context";
import { paidProcedure, router } from "../index";
import {
	CURRENCIES,
	escapeLike,
	round2,
	timezone,
	tradeDay,
	tradeMoment,
} from "../trading";

const PAGE_SIZE = 25;

const amount = (max: number) => z.number().finite().min(-max).max(max);

const tradeInput = z
	.object({
		accountId: z.uuid(),
		symbol: z
			.string()
			.trim()
			.min(1, "Indique le symbole.")
			.max(30)
			.transform((s) => s.toUpperCase()),
		side: z.enum(tradeSide.enumValues),
		assetClass: z.enum(assetClass.enumValues).nullable(),
		status: z.enum(["open", "closed"]),
		openedAt: z.iso.datetime(),
		closedAt: z.iso.datetime().nullable(),
		quantity: z.number().finite().positive().max(1e11).nullable(),
		entryPrice: amount(1e11).nullable(),
		exitPrice: amount(1e11).nullable(),
		stopLoss: amount(1e11).nullable(),
		takeProfit: amount(1e11).nullable(),
		/** Gain ou perte avant frais, tel qu'affiché par la plateforme. */
		grossPnl: amount(1e15).nullable(),
		/** Commissions et swaps (négatif si c'est un crédit). */
		fees: amount(1e15),
		notes: z.string().trim().max(5000).nullable(),
	})
	.superRefine((v, ctx) => {
		if (v.status === "closed" && v.grossPnl === null) {
			ctx.addIssue({
				code: "custom",
				path: ["grossPnl"],
				message: "Indique le résultat du trade.",
			});
		}
		if (v.closedAt && Date.parse(v.closedAt) < Date.parse(v.openedAt)) {
			ctx.addIssue({
				code: "custom",
				path: ["closedAt"],
				message: "La clôture doit être après l'ouverture.",
			});
		}
	});
type TradeInput = z.infer<typeof tradeInput>;

const dec = (n: number | null) => (n === null ? null : String(n));

/**
 * R multiple calculé sur les prix : (sortie − entrée) ÷ (entrée − stop), signé selon le sens.
 * Il ne dépend ni de la taille ni de la valeur du point, donc marche pour tous les marchés.
 */
function rMultiple(input: TradeInput) {
	const { entryPrice: entry, exitPrice: exit, stopLoss: stop } = input;
	if (entry === null || exit === null || stop === null || entry === stop)
		return null;
	const direction = input.side === "long" ? 1 : -1;
	const r = round2((direction * (exit - entry)) / Math.abs(entry - stop));
	return Math.abs(r) < 1e7 ? r : null;
}

function toRow(input: TradeInput) {
	const closed = input.status === "closed";
	const r = closed ? rMultiple(input) : null;
	return {
		accountId: input.accountId,
		symbol: input.symbol,
		side: input.side,
		assetClass: input.assetClass,
		status: input.status,
		openedAt: new Date(input.openedAt),
		closedAt: closed && input.closedAt ? new Date(input.closedAt) : null,
		quantity: dec(input.quantity),
		entryPrice: dec(input.entryPrice),
		exitPrice: closed ? dec(input.exitPrice) : null,
		stopLoss: dec(input.stopLoss),
		takeProfit: dec(input.takeProfit),
		fees: input.fees.toFixed(2),
		pnl: closed ? round2((input.grossPnl ?? 0) - input.fees).toFixed(2) : null,
		rMultiple: r === null ? null : r.toFixed(2),
		notes: input.notes || null,
	};
}

/** Vérifie que le compte appartient bien à l'utilisateur. */
async function assertOwnAccount(
	ctx: Context & { session: NonNullable<Context["session"]> },
	accountId: string,
) {
	const [account] = await ctx.db
		.select({ id: tradingAccount.id })
		.from(tradingAccount)
		.where(
			and(
				eq(tradingAccount.id, accountId),
				eq(tradingAccount.userId, ctx.session.user.id),
			),
		);
	if (!account) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Compte introuvable." });
	}
}

const byId = z.object({ id: z.uuid() });

const notFound = () =>
	new TRPCError({ code: "NOT_FOUND", message: "Trade introuvable." });

const num = (v: string | null) => (v === null ? null : Number(v));

const listInput = z.object({
	tz: timezone,
	accountId: z.uuid().optional(),
	/** Tous les comptes d'une devise (périmètre du tableau de bord). */
	currency: z.enum(CURRENCIES).optional(),
	side: z.enum(tradeSide.enumValues).optional(),
	result: z.enum(["win", "loss", "breakeven", "open"]).optional(),
	symbol: z.string().trim().max(30).optional(),
	/** Bornes incluses, en jours de l'utilisateur (AAAA-MM-JJ). */
	from: z.iso.date().optional(),
	to: z.iso.date().optional(),
	page: z.number().int().min(1).max(10_000).default(1),
	pageSize: z.number().int().min(1).max(100).default(PAGE_SIZE),
});

function resultWhere(result: z.infer<typeof listInput>["result"]) {
	switch (result) {
		case "win":
			return sql`${trade.status} = 'closed' and ${trade.pnl} > 0`;
		case "loss":
			return sql`${trade.status} = 'closed' and ${trade.pnl} < 0`;
		case "breakeven":
			return sql`${trade.status} = 'closed' and ${trade.pnl} = 0`;
		case "open":
			return eq(trade.status, "open");
		default:
			return undefined;
	}
}

export const tradesRouter = router({
	/** Liste filtrée et paginée, avec un résumé par devise des trades filtrés. */
	list: paidProcedure.input(listInput).query(async ({ ctx, input }) => {
		const day = tradeDay(input.tz);
		const where = and(
			eq(trade.userId, ctx.session.user.id),
			input.accountId ? eq(trade.accountId, input.accountId) : undefined,
			input.currency ? eq(tradingAccount.currency, input.currency) : undefined,
			input.side ? eq(trade.side, input.side) : undefined,
			resultWhere(input.result),
			input.symbol
				? ilike(trade.symbol, `%${escapeLike(input.symbol)}%`)
				: undefined,
			input.from ? sql`${day} >= ${input.from}::date` : undefined,
			input.to ? sql`${day} <= ${input.to}::date` : undefined,
		);

		const [rows, summary] = await Promise.all([
			ctx.db
				.select({
					id: trade.id,
					symbol: trade.symbol,
					side: trade.side,
					status: trade.status,
					assetClass: trade.assetClass,
					openedAt: trade.openedAt,
					closedAt: trade.closedAt,
					day: sql<string>`${day}::text`,
					quantity: trade.quantity,
					entryPrice: trade.entryPrice,
					exitPrice: trade.exitPrice,
					pnl: trade.pnl,
					rMultiple: trade.rMultiple,
					hasNotes: sql<boolean>`coalesce(length(${trade.notes}), 0) > 0`,
					accountId: tradingAccount.id,
					accountName: tradingAccount.name,
					currency: tradingAccount.currency,
				})
				.from(trade)
				.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
				.where(where)
				.orderBy(desc(tradeMoment), desc(trade.createdAt))
				.limit(input.pageSize)
				.offset((input.page - 1) * input.pageSize),
			ctx.db
				.select({
					currency: tradingAccount.currency,
					count: sql<number>`count(*)::int`,
					closed: sql<number>`(count(*) filter (where ${trade.status} = 'closed'))::int`,
					wins: sql<number>`(count(*) filter (where ${trade.status} = 'closed' and ${trade.pnl} > 0))::int`,
					netPnl: sql<number>`coalesce(sum(${trade.pnl}) filter (where ${trade.status} = 'closed'), 0)::float8`,
				})
				.from(trade)
				.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
				.where(where)
				.groupBy(tradingAccount.currency),
		]);

		return {
			items: rows.map((r) => ({
				...r,
				openedAt: r.openedAt.toISOString(),
				closedAt: r.closedAt?.toISOString() ?? null,
				quantity: num(r.quantity),
				entryPrice: num(r.entryPrice),
				exitPrice: num(r.exitPrice),
				pnl: num(r.pnl),
				rMultiple: num(r.rMultiple),
			})),
			total: summary.reduce((n, s) => n + s.count, 0),
			pageSize: input.pageSize,
			summary: summary.map((s) => ({ ...s, netPnl: round2(s.netPnl) })),
		};
	}),

	/** Symboles déjà tradés (les plus récents d'abord), avec leur dernier marché : suggestions de saisie. */
	symbols: paidProcedure.query(({ ctx }) =>
		ctx.db
			.select({
				symbol: trade.symbol,
				assetClass: sql<
					(typeof assetClass.enumValues)[number] | null
				>`(array_agg(${trade.assetClass} order by ${trade.openedAt} desc))[1]`,
			})
			.from(trade)
			.where(eq(trade.userId, ctx.session.user.id))
			.groupBy(trade.symbol)
			.orderBy(desc(sql`max(${trade.openedAt})`))
			.limit(40),
	),

	/** Un trade, prêt à être affiché dans le formulaire de modification. */
	get: paidProcedure.input(byId).query(async ({ ctx, input }) => {
		const [t] = await ctx.db
			.select()
			.from(trade)
			.where(
				and(eq(trade.id, input.id), eq(trade.userId, ctx.session.user.id)),
			);
		if (!t) throw notFound();
		const fees = Number(t.fees);
		const pnl = num(t.pnl);
		return {
			id: t.id,
			accountId: t.accountId,
			symbol: t.symbol,
			side: t.side,
			assetClass: t.assetClass,
			status: t.status === "open" ? ("open" as const) : ("closed" as const),
			openedAt: t.openedAt.toISOString(),
			closedAt: t.closedAt?.toISOString() ?? null,
			quantity: num(t.quantity),
			entryPrice: num(t.entryPrice),
			exitPrice: num(t.exitPrice),
			stopLoss: num(t.stopLoss),
			takeProfit: num(t.takeProfit),
			fees,
			grossPnl: pnl === null ? null : round2(pnl + fees),
			pnl,
			rMultiple: num(t.rMultiple),
			notes: t.notes,
		};
	}),

	create: paidProcedure.input(tradeInput).mutation(async ({ ctx, input }) => {
		await assertOwnAccount(ctx, input.accountId);
		const [row] = await ctx.db
			.insert(trade)
			.values({ userId: ctx.session.user.id, ...toRow(input) })
			.returning({ id: trade.id });
		return row;
	}),

	update: paidProcedure
		.input(z.intersection(tradeInput, byId))
		.mutation(async ({ ctx, input }) => {
			await assertOwnAccount(ctx, input.accountId);
			const [row] = await ctx.db
				.update(trade)
				.set(toRow(input))
				.where(
					and(eq(trade.id, input.id), eq(trade.userId, ctx.session.user.id)),
				)
				.returning({ id: trade.id });
			if (!row) throw notFound();
			return row;
		}),

	remove: paidProcedure.input(byId).mutation(async ({ ctx, input }) => {
		const [row] = await ctx.db
			.delete(trade)
			.where(and(eq(trade.id, input.id), eq(trade.userId, ctx.session.user.id)))
			.returning({ id: trade.id });
		if (!row) throw notFound();
		return row;
	}),
});
