import type { Database } from "@journal-trading/db";
import {
	setup,
	tag,
	trade,
	tradeTag,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { and, asc, eq, isNotNull, type SQL, sql } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";
import { buildWhatIf, detectPatterns } from "../insights";
import type { WeekTrade } from "../review";
import { evaluateRules } from "../rules";
import { computeEmotionStats, computeStats } from "../stats";
import {
	round2,
	type Scope,
	scope,
	scopeWhere,
	timezone,
	tradeDay,
	tradeMoment,
} from "../trading";
import { loadRules, loadRuleTrades } from "./rules";

const PERIODS = ["30d", "90d", "ytd", "all"] as const;

/** Premier jour inclus de la période, dans le fuseau de l'utilisateur. */
function periodStart(
	period: (typeof PERIODS)[number],
	tz: string,
): SQL | undefined {
	const today = sql`(now() at time zone ${tz})::date`;
	switch (period) {
		case "30d":
			return sql`${today} - 29`;
		case "90d":
			return sql`${today} - 89`;
		case "ytd":
			return sql`date_trunc('year', now() at time zone ${tz})::date`;
		default:
			return undefined;
	}
}

const closed = and(eq(trade.status, "closed"), isNotNull(trade.pnl));

export const statsRouter = router({
	/** Indicateurs du tableau de bord et courbe des résultats cumulés, jour par jour. */
	dashboard: paidProcedure
		.input(z.object({ scope, tz: timezone, period: z.enum(PERIODS) }))
		.query(async ({ ctx, input }) => {
			const userId = ctx.session.user.id;
			const day = tradeDay(input.tz);
			const since = periodStart(input.period, input.tz);

			const [rows, open] = await Promise.all([
				ctx.db
					.select({
						day: sql<string>`${day}::text`,
						pnl: sql<number>`${trade.pnl}::float8`,
						rMultiple: sql<number | null>`${trade.rMultiple}::float8`,
						score: trade.score,
						scoreDiscipline: trade.scoreDiscipline,
						scorePsychology: trade.scorePsychology,
						scoreExecution: trade.scoreExecution,
						emotionBefore: trade.emotionBefore,
					})
					.from(trade)
					.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
					.where(
						and(
							scopeWhere(userId, input.scope),
							closed,
							since ? sql`${day} >= ${since}` : undefined,
						),
					)
					.orderBy(asc(tradeMoment), asc(trade.createdAt)),
				ctx.db
					.select({ n: sql<number>`count(*)::int` })
					.from(trade)
					.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
					.where(
						and(scopeWhere(userId, input.scope), eq(trade.status, "open")),
					),
			]);

			return { ...computeStats(rows), openTrades: open[0]?.n ?? 0 };
		}),

	/** Résultat net et nombre de trades de chaque jour d'un mois (AAAA-MM). */
	calendar: paidProcedure
		.input(
			z.object({
				scope,
				tz: timezone,
				month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
			}),
		)
		.query(async ({ ctx, input }) => {
			const day = tradeDay(input.tz);
			const first = `${input.month}-01`;
			// group by 1 : le fuseau est un paramètre, Postgres ne reconnaîtrait pas
			// deux fois la même expression dans SELECT et GROUP BY.
			const rows = await ctx.db
				.select({
					day: sql<string>`${day}::text`,
					pnl: sql<number>`sum(${trade.pnl})::float8`,
					trades: sql<number>`count(*)::int`,
					/** Score moyen des trades notés de ce jour, et combien sont notés. */
					avgScore: sql<number | null>`round(avg(${trade.score}))::int`,
					scored: sql<number>`count(${trade.score})::int`,
				})
				.from(trade)
				.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
				.where(
					and(
						scopeWhere(ctx.session.user.id, input.scope),
						closed,
						sql`${day} >= ${first}::date`,
						sql`${day} < (${first}::date + interval '1 month')`,
					),
				)
				.groupBy(sql`1`)
				.orderBy(sql`1`);

			const days = rows.map((r) => ({ ...r, pnl: round2(r.pnl) }));
			return {
				days,
				netPnl: round2(days.reduce((s, d) => s + d.pnl, 0)),
				tradeCount: days.reduce((s, d) => s + d.trades, 0),
			};
		}),

	/** Coût des émotions : résultats par émotion, tranche de score, jour de la semaine et heure. */
	emotions: paidProcedure
		.input(z.object({ scope, tz: timezone, period: z.enum(PERIODS) }))
		.query(async ({ ctx, input }) => {
			const day = tradeDay(input.tz);
			const since = periodStart(input.period, input.tz);
			const where = and(
				scopeWhere(ctx.session.user.id, input.scope),
				closed,
				since ? sql`${day} >= ${since}` : undefined,
			);
			const [rows, tagged] = await Promise.all([
				ctx.db
					.select({
						id: trade.id,
						pnl: sql<number>`${trade.pnl}::float8`,
						score: trade.score,
						emotionBefore: trade.emotionBefore,
						weekday: sql<number>`extract(isodow from ${day})::int`,
						hour: sql<number>`extract(hour from ${trade.openedAt} at time zone ${input.tz})::int`,
					})
					.from(trade)
					.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
					.where(where),
				// Erreurs notées sur ces mêmes trades.
				ctx.db
					.select({ tradeId: trade.id, name: tag.name })
					.from(trade)
					.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
					.innerJoin(tradeTag, eq(tradeTag.tradeId, trade.id))
					.innerJoin(tag, eq(tag.id, tradeTag.tagId))
					.where(where),
			]);
			const mistakes = new Map<string, string[]>();
			for (const t of tagged)
				mistakes.set(t.tradeId, [...(mistakes.get(t.tradeId) ?? []), t.name]);
			return computeEmotionStats(
				rows.map((r) => ({ ...r, mistakes: mistakes.get(r.id) })),
			);
		}),

	/**
	 * Analyses : schémas qui ressortent des trades, et scénarios « Et si… ».
	 * `summary` (tableau de bord) : les schémas seulement.
	 */
	insights: paidProcedure
		.input(
			z.object({
				scope,
				tz: timezone,
				period: z.enum(PERIODS),
				summary: z.boolean().default(false),
			}),
		)
		.query(async ({ ctx, input }) => {
			const day = tradeDay(input.tz);
			const since = periodStart(input.period, input.tz);
			const { trades, currency: found } = await loadInsightTrades(
				ctx.db,
				ctx.session.user.id,
				input.tz,
				{
					scope: input.scope,
					where: since ? sql`${day} >= ${since}` : undefined,
					// Le tableau de bord n'affiche que les schémas : pas besoin des règles.
					withRules: !input.summary,
				},
			);
			const currency =
				found ?? ("currency" in input.scope ? input.scope.currency : "USD");
			const detected = detectPatterns(trades, currency);
			const whatIf = input.summary ? null : buildWhatIf(trades);
			if (ctx.plan !== "pro") {
				// Essentiel : le chiffre, pas le détail. L'app montre ce que coûte
				// le pire schéma et invite à passer à Pro pour savoir lesquels.
				const bad = detected.patterns.filter((p) => p.tone === "bad");
				// Le montant affiché doit se retrouver tel quel en Pro : « hold-losers »
				// est classé sur la somme de toutes les pertes, que son texte ne cite pas.
				const priced = bad.filter((p) => p.id !== "hold-losers");
				const worst = whatIf?.scenarios.find((sc) => sc.pnl < 0);
				return {
					currency,
					closedTrades: trades.length,
					enough: detected.enough,
					needed: detected.needed,
					patterns: [],
					whatIf: null,
					locked: {
						patterns: bad.length,
						topCost: priced.length
							? round2(-Math.min(...priced.map((p) => p.impact)))
							: null,
						topGain: worst ? round2(-worst.pnl) : null,
					},
				};
			}
			return {
				currency,
				closedTrades: trades.length,
				...detected,
				whatIf,
				locked: null,
			};
		}),
});

/**
 * Trades clôturés du périmètre, au format des analyses (schémas, « Et si… »,
 * revue de la semaine). `withRules` marque les trades qui enfreignent une règle
 * active ; `rulesSince` limite les trades relus pour ce calcul.
 */
export async function loadInsightTrades(
	db: Database,
	userId: string,
	tz: string,
	{
		scope: s,
		where,
		withRules,
		rulesSince,
	}: { scope: Scope; where?: SQL; withRules: boolean; rulesSince?: Date },
) {
	const day = tradeDay(tz);
	const filter = and(scopeWhere(userId, s), closed, where);
	const [rows, tagged, rules] = await Promise.all([
		db
			.select({
				id: trade.id,
				day: sql<string>`${day}::text`,
				openedAt: trade.openedAt,
				closedAt: trade.closedAt,
				hour: sql<number>`extract(hour from ${trade.openedAt} at time zone ${tz})::int`,
				weekday: sql<number>`extract(isodow from ${day})::int`,
				pnl: sql<number>`${trade.pnl}::float8`,
				quantity: sql<number | null>`${trade.quantity}::float8`,
				symbol: trade.symbol,
				score: trade.score,
				emotionBefore: trade.emotionBefore,
				followedPlan: trade.followedPlan,
				stopPlaced: trade.stopPlaced,
				sizeRespected: trade.sizeRespected,
				rulesFollowed: trade.rulesFollowed,
				setupRules: setup.rules,
				currency: tradingAccount.currency,
			})
			.from(trade)
			.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
			.leftJoin(setup, eq(trade.setupId, setup.id))
			.where(filter),
		// Erreurs notées sur ces mêmes trades.
		db
			.select({ tradeId: trade.id, name: tag.name })
			.from(trade)
			.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
			.innerJoin(tradeTag, eq(tradeTag.tradeId, trade.id))
			.innerJoin(tag, eq(tag.id, tradeTag.tagId))
			.where(filter),
		withRules
			? loadRules(db, userId).then((list) =>
					list.filter((r) => r.rule.active).map((r) => r.rule),
				)
			: Promise.resolve([]),
	]);

	// Trades qui enfreignent une règle active.
	const broken = new Set<string>();
	if (rules.length) {
		const all = await loadRuleTrades(db, userId, rulesSince);
		for (const v of evaluateRules(rules, all, tz)) broken.add(v.tradeId);
	}
	const mistakes = new Map<string, string[]>();
	for (const t of tagged)
		mistakes.set(t.tradeId, [...(mistakes.get(t.tradeId) ?? []), t.name]);

	const trades: WeekTrade[] = rows.map((r) => {
		const followed = new Set(r.rulesFollowed);
		return {
			id: r.id,
			day: r.day,
			openedAt: r.openedAt.getTime(),
			closedAt: r.closedAt?.getTime() ?? null,
			hour: r.hour,
			weekday: r.weekday,
			pnl: r.pnl,
			quantity: r.quantity,
			symbol: r.symbol,
			score: r.score,
			emotionBefore: r.emotionBefore,
			followedPlan: r.followedPlan,
			stopPlaced: r.stopPlaced,
			sizeRespected: r.sizeRespected,
			mistakes: mistakes.get(r.id) ?? [],
			skippedSetupRule:
				!!r.setupRules?.length &&
				!r.setupRules.every((x) => followed.has(x.id)),
			brokeRule: broken.has(r.id),
		};
	});
	return {
		trades,
		currency: rows[0]?.currency ?? null,
		hasRules: rules.length > 0,
	};
}
