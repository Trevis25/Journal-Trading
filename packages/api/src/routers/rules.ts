import type { Database } from "@journal-trading/db";
import { rule, trade, tradingAccount } from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, gte, or, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import {
	describeRule,
	evaluateRules,
	local,
	type Rule,
	type RuleTrade,
	todayStatus,
} from "../rules";
import { EMOTIONS_BEFORE } from "../score";
import { round2, timezone } from "../trading";

const MAX_RULES = 30;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide.");

/** Une règle : son type et ses valeurs, vérifiés selon le type. */
export const ruleDefinition = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("max_trades_per_day"),
		params: z.object({ max: z.number().int().min(1).max(100) }),
	}),
	z.object({
		type: z.literal("max_consecutive_losses"),
		params: z.object({ max: z.number().int().min(1).max(20) }),
	}),
	z.object({
		type: z.literal("max_daily_loss"),
		params: z.object({ amount: z.number().positive().max(1e9) }),
	}),
	z.object({
		type: z.literal("cooldown_after_loss"),
		params: z.object({ minutes: z.number().int().min(1).max(1440) }),
	}),
	z.object({
		type: z.literal("trading_window"),
		params: z
			.object({ start: hhmm, end: hhmm })
			.refine((p) => p.start !== p.end, "Le début et la fin sont identiques."),
	}),
	z.object({
		type: z.literal("require_stop"),
		params: z.object({}),
	}),
	z.object({
		type: z.literal("avoid_emotions"),
		params: z.object({
			emotions: z.array(z.enum(EMOTIONS_BEFORE)).min(1).max(8),
		}),
	}),
]);

/** Règles de l'utilisateur, au format du module de vérification. */
export async function loadRules(db: Database, userId: string) {
	const rows = await db
		.select({
			id: rule.id,
			type: rule.type,
			params: rule.params,
			accountId: rule.accountId,
			active: rule.active,
			createdAt: rule.createdAt,
			accountName: tradingAccount.name,
			currency: tradingAccount.currency,
		})
		.from(rule)
		.leftJoin(tradingAccount, eq(rule.accountId, tradingAccount.id))
		.where(eq(rule.userId, userId))
		.orderBy(asc(rule.createdAt));
	return rows.map((r) => ({
		rule: {
			id: r.id,
			type: r.type,
			params: r.params,
			accountId: r.accountId,
			active: r.active,
			createdAt: r.createdAt.toISOString(),
		} as Rule,
		accountName: r.accountName,
		currency: r.currency,
	}));
}

/** Trades de l'utilisateur au format des règles ; `since` limite aux plus récents. */
export async function loadRuleTrades(
	db: Database,
	userId: string,
	since?: Date,
): Promise<RuleTrade[]> {
	const rows = await db
		.select({
			id: trade.id,
			accountId: trade.accountId,
			currency: tradingAccount.currency,
			symbol: trade.symbol,
			openedAt: trade.openedAt,
			closedAt: trade.closedAt,
			pnl: sql<number | null>`${trade.pnl}::float8`,
			stopPlaced: trade.stopPlaced,
			emotionBefore: trade.emotionBefore,
		})
		.from(trade)
		.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
		.where(
			and(
				eq(trade.userId, userId),
				since
					? or(gte(trade.openedAt, since), gte(trade.closedAt, since))
					: undefined,
			),
		);
	return rows.map((t) => ({
		...t,
		openedAt: t.openedAt.toISOString(),
		closedAt: t.closedAt?.toISOString() ?? null,
	}));
}

/** Alertes d'un trade qui vient d'être enregistré (règles actives seulement). */
export async function violationsForTrade(
	db: Database,
	userId: string,
	tradeId: string,
	openedAt: Date,
	tz: string,
) {
	const rules = (await loadRules(db, userId)).filter((r) => r.rule.active);
	if (!rules.length) return [];
	// Deux jours avant l'ouverture suffisent (pauses à cheval sur minuit).
	const trades = await loadRuleTrades(
		db,
		userId,
		new Date(openedAt.getTime() - 2 * 86_400_000),
	);
	const byId = new Map(rules.map((r) => [r.rule.id, r]));
	return evaluateRules(
		rules.map((r) => r.rule),
		trades,
		tz,
	)
		.filter((v) => {
			const r = byId.get(v.ruleId);
			return v.tradeId === tradeId && !!r && appliesTo(r.rule, v.day, tz);
		})
		.map((v) => {
			const r = byId.get(v.ruleId);
			return {
				rule: r ? describeRule(r.rule, r.currency ?? undefined) : "",
				message: v.message,
			};
		});
}

/**
 * Une règle compte à partir du jour de sa création (on saisit souvent ses trades
 * le soir : une règle créée à 10 h vaut aussi pour le trade de 9 h 30).
 */
const appliesTo = (r: Rule, day: string, tz: string) =>
	day >= local(r.createdAt, tz).day;

type Totals = { count: number; pnl: Record<string, number> };
const emptyTotals = (): Totals => ({ count: 0, pnl: {} });

const ownRule = (userId: string, id: string) =>
	and(eq(rule.id, id), eq(rule.userId, userId));

export const rulesRouter = router({
	/** Règles, état du jour et ce que leur non-respect a coûté. */
	list: paidProcedure
		.input(z.object({ tz: timezone }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const [rules, trades] = await Promise.all([
				loadRules(ctx.db, userId),
				loadRuleTrades(ctx.db, userId),
			]);
			const violations = evaluateRules(
				rules.map((r) => r.rule),
				trades,
				input.tz,
			);
			const statuses = new Map(
				todayStatus(
					rules.map((r) => r.rule),
					trades,
					input.tz,
					new Date(),
				).map((s) => [s.ruleId, s]),
			);

			return rules.map(({ rule: r, accountName, currency }) => {
				const all = emptyTotals();
				const since = emptyTotals();
				for (const v of violations) {
					if (v.ruleId !== r.id) continue;
					for (const totals of appliesTo(r, v.day, input.tz)
						? [all, since]
						: [all]) {
						totals.count++;
						if (v.pnl !== null)
							totals.pnl[v.currency] = round2(
								(totals.pnl[v.currency] ?? 0) + v.pnl,
							);
					}
				}
				return {
					...r,
					description: describeRule(r, currency ?? undefined),
					accountName,
					status: statuses.get(r.id) ?? null,
					/** Trades hors règle depuis la création de la règle. */
					since,
					/** Trades hors règle sur tout l'historique (ce que la règle t'aurait évité). */
					all,
				};
			});
		}),

	/** État des règles actives maintenant, pour prévenir avant le prochain trade. */
	today: paidProcedure
		.input(z.object({ tz: timezone }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const rules = (await loadRules(ctx.db, userId)).filter(
				(r) => r.rule.active,
			);
			if (!rules.length) return [];
			const trades = await loadRuleTrades(
				ctx.db,
				userId,
				new Date(Date.now() - 2 * 86_400_000),
			);
			const byId = new Map(rules.map((r) => [r.rule.id, r]));
			return todayStatus(
				rules.map((r) => r.rule),
				trades,
				input.tz,
				new Date(),
			).map((s) => {
				const r = byId.get(s.ruleId);
				return {
					...s,
					description: r ? describeRule(r.rule, r.currency ?? undefined) : "",
				};
			});
		}),

	/** Dernières alertes : trades ouverts hors règle depuis la création de chaque règle. */
	alerts: paidProcedure
		.input(
			z.object({
				tz: timezone,
				limit: z.number().int().min(1).max(100).default(30),
			}),
		)
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const [rules, trades] = await Promise.all([
				loadRules(ctx.db, userId),
				loadRuleTrades(ctx.db, userId),
			]);
			const byId = new Map(rules.map((r) => [r.rule.id, r]));
			return evaluateRules(
				rules.map((r) => r.rule),
				trades,
				input.tz,
			)
				.filter((v) => {
					const r = byId.get(v.ruleId);
					return !!r && appliesTo(r.rule, v.day, input.tz);
				})
				.slice(0, input.limit)
				.map((v) => {
					const r = byId.get(v.ruleId);
					return {
						...v,
						rule: r ? describeRule(r.rule, r.currency ?? undefined) : "",
					};
				});
		}),

	create: paidProcedure
		.input(
			z.intersection(
				ruleDefinition,
				z.object({ accountId: z.uuid().nullable() }),
			),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			if (input.accountId) {
				const [own] = await ctx.db
					.select({ id: tradingAccount.id })
					.from(tradingAccount)
					.where(
						and(
							eq(tradingAccount.id, input.accountId),
							eq(tradingAccount.userId, userId),
						),
					);
				if (!own)
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Compte introuvable.",
					});
			}
			const [existing] = await ctx.db
				.select({ n: count() })
				.from(rule)
				.where(eq(rule.userId, userId));
			if ((existing?.n ?? 0) >= MAX_RULES)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: `Tu as atteint la limite de ${MAX_RULES} règles.`,
				});
			const [row] = await ctx.db
				.insert(rule)
				.values({
					userId,
					accountId: input.accountId,
					type: input.type,
					params: input.params,
				})
				.returning({ id: rule.id });
			return row;
		}),

	setActive: paidProcedure
		.input(z.object({ id: z.uuid(), active: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(rule)
				.set({ active: input.active })
				.where(ownRule(ctx.session.user.id, input.id))
				.returning({ id: rule.id });
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Règle introuvable.",
				});
			return row;
		}),

	remove: paidProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.delete(rule)
				.where(ownRule(ctx.session.user.id, input.id))
				.returning({ id: rule.id });
			if (!row)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Règle introuvable.",
				});
			return row;
		}),
});
