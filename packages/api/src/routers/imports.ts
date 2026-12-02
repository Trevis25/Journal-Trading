import {
	trade,
	tradeImport,
	tradeSide,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { recordFirstTrade } from "../analytics";
import { paidProcedure, router } from "../index";
import { computeR } from "../score";
import { guessAssetClass, round2 } from "../trading";
import { assertOwnAccount } from "./trades";

/** Au-delà, le trader découpe son fichier (ou on passera par une tâche de fond). */
const MAX_TRADES = 5000;
const CHUNK = 500;

const amount = (max: number) => z.number().finite().min(-max).max(max);

/** Un trade lu dans le fichier, déjà normalisé par le navigateur. */
const importedTrade = z
	.object({
		/** Ticket ou n° de position ; à défaut, une empreinte calculée sur ses valeurs. */
		externalId: z.string().trim().min(1).max(120),
		symbol: z
			.string()
			.trim()
			.min(1)
			.max(30)
			.transform((s) => s.toUpperCase()),
		side: z.enum(tradeSide.enumValues),
		openedAt: z.iso.datetime(),
		closedAt: z.iso.datetime().nullable(),
		quantity: z.number().finite().positive().max(1e11).nullable(),
		entryPrice: amount(1e11).nullable(),
		exitPrice: amount(1e11).nullable(),
		stopLoss: amount(1e11).nullable(),
		takeProfit: amount(1e11).nullable(),
		/** Gain ou perte avant frais. */
		grossPnl: amount(1e15),
		/** Commissions, taxes et swap (positif = coût). */
		fees: amount(1e15),
	})
	.refine(
		(t) => !t.closedAt || Date.parse(t.closedAt) >= Date.parse(t.openedAt),
		{ message: "Clôture avant l'ouverture." },
	);

const dec = (n: number | null) => (n === null || n === 0 ? null : String(n));

export const importsRouter = router({
	/**
	 * Enregistre les trades d'un fichier. Ceux déjà présents dans le compte
	 * (même identifiant d'origine) sont ignorés : on peut réimporter sans risque.
	 */
	commit: paidProcedure
		.input(
			z.object({
				accountId: z.uuid(),
				fileName: z.string().trim().min(1).max(200),
				format: z.enum([
					"mt4",
					"mt5",
					"ctrader",
					"topstepx",
					"topstepx_orders",
					"csv",
				]),
				trades: z.array(importedTrade).min(1).max(MAX_TRADES),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertOwnAccount(ctx, input.accountId);
			const userId = ctx.session.user.id;

			const result = await ctx.db.transaction(async (tx) => {
				const [created] = await tx
					.insert(tradeImport)
					.values({
						userId,
						accountId: input.accountId,
						fileName: input.fileName,
						format: input.format,
						received: input.trades.length,
						imported: 0,
						duplicates: 0,
					})
					.returning({ id: tradeImport.id });
				if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

				const rows = input.trades.map((t) => {
					const r = computeR(t.side, t.entryPrice, t.exitPrice, t.stopLoss);
					return {
						userId,
						accountId: input.accountId,
						importId: created.id,
						source: "file" as const,
						externalId: t.externalId,
						symbol: t.symbol,
						side: t.side,
						assetClass: guessAssetClass(t.symbol),
						status: "closed" as const,
						openedAt: new Date(t.openedAt),
						closedAt: t.closedAt ? new Date(t.closedAt) : null,
						quantity: t.quantity === null ? null : String(t.quantity),
						entryPrice: dec(t.entryPrice),
						exitPrice: dec(t.exitPrice),
						// Un stop ou un objectif à 0 veut dire « aucun » dans MetaTrader.
						stopLoss: dec(t.stopLoss),
						takeProfit: dec(t.takeProfit),
						fees: t.fees.toFixed(2),
						pnl: round2(t.grossPnl - t.fees).toFixed(2),
						rMultiple: r === null ? null : r.toFixed(2),
						stopPlaced: t.stopLoss ? true : null,
					};
				});

				let imported = 0;
				for (let i = 0; i < rows.length; i += CHUNK) {
					const inserted = await tx
						.insert(trade)
						.values(rows.slice(i, i + CHUNK))
						.onConflictDoNothing({
							target: [trade.accountId, trade.externalId],
						})
						.returning({ id: trade.id });
					imported += inserted.length;
				}
				const duplicates = rows.length - imported;
				await tx
					.update(tradeImport)
					.set({ imported, duplicates })
					.where(eq(tradeImport.id, created.id));
				return { importId: created.id, imported, duplicates };
			});
			await recordFirstTrade(ctx.db, ctx.session.user.id, "import");
			return result;
		}),

	/** Historique des imports, avec le nombre de trades encore présents. */
	list: paidProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: tradeImport.id,
				fileName: tradeImport.fileName,
				format: tradeImport.format,
				received: tradeImport.received,
				imported: tradeImport.imported,
				duplicates: tradeImport.duplicates,
				createdAt: tradeImport.createdAt,
				accountName: tradingAccount.name,
				remaining: sql<number>`(select count(*) from ${trade} where ${trade.importId} = ${tradeImport.id})::int`,
			})
			.from(tradeImport)
			.innerJoin(tradingAccount, eq(tradeImport.accountId, tradingAccount.id))
			.where(eq(tradeImport.userId, ctx.session.user.id))
			.orderBy(desc(tradeImport.createdAt))
			.limit(20);
		return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
	}),

	/** Annule un import : supprime les trades qu'il a ajoutés. */
	undo: paidProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			return ctx.db.transaction(async (tx) => {
				const [found] = await tx
					.select({ id: tradeImport.id })
					.from(tradeImport)
					.where(
						and(eq(tradeImport.id, input.id), eq(tradeImport.userId, userId)),
					);
				if (!found)
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Import introuvable.",
					});
				const removed = await tx
					.delete(trade)
					.where(and(eq(trade.importId, input.id), eq(trade.userId, userId)))
					.returning({ id: trade.id });
				await tx.delete(tradeImport).where(eq(tradeImport.id, input.id));
				return { removed: removed.length };
			});
		}),
});
