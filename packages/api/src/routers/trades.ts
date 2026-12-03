import {
	assetClass,
	setup,
	tag,
	trade,
	tradeAttachment,
	tradeSide,
	tradeTag,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { recordFirstTrade } from "../analytics";
import { findOwnedCapture, listCaptures } from "../captures";
import type { Context } from "../context";
import { paidProcedure, router } from "../index";
import {
	deleteMistake,
	mistakeName,
	mistakesInput,
	mistakesOf,
	SUGGESTED_MISTAKES,
	setTradeMistakes,
} from "../mistakes";
import { propAlerts } from "../prop";
import {
	computeR,
	computeRTarget,
	EMOTIONS_AFTER,
	EMOTIONS_BEFORE,
	scoreTrade,
} from "../score";
import {
	followedOf,
	ownedSetup,
	rulesFollowedInput,
	type SetupRule,
} from "../setups";
import {
	CURRENCIES,
	escapeLike,
	round2,
	timezone,
	tradeDay,
	tradeMoment,
} from "../trading";
import { propStatuses } from "./accounts";
import { violationsForTrade } from "./rules";

/** Après un trade : la marge du challenge fond-elle ? (compte prop firm suivi) */
async function propAlertsAfter(
	ctx: Context & { session: NonNullable<Context["session"]> },
	accountId: string,
	tz: string | undefined,
) {
	if (!tz) return [];
	const [status] = await propStatuses(ctx.db, ctx.session.user.id, tz, {
		accountId,
	});
	return status ? propAlerts(status, status.name, status.currency) : [];
}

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

		// Check-in émotionnel (facultatif : sans émotion déclarée, pas de score).
		emotionBefore: z.enum(EMOTIONS_BEFORE).nullable().default(null),
		emotionAfter: z.enum(EMOTIONS_AFTER).nullable().default(null),
		emotionIntensity: z.number().int().min(1).max(5).nullable().default(null),
		followedPlan: z.boolean().nullable().default(null),
		stopPlaced: z.boolean().nullable().default(null),
		sizeRespected: z.boolean().nullable().default(null),
		exitAsPlanned: z.boolean().nullable().default(null),
		/** Erreurs commises (« Stop déplacé »…), créées à la volée si nouvelles. */
		mistakes: mistakesInput,
		/** Stratégie suivie, et ses règles cochées (identifiants). */
		setupId: z.uuid().nullable().default(null),
		rulesFollowed: rulesFollowedInput,
		/** Fuseau du trader : sert à vérifier ses règles (« pas plus de 3 trades par jour »). */
		tz: timezone.optional(),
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

type ScoreSource = {
	status: "open" | "closed" | "canceled";
	side: "long" | "short";
	entryPrice: number | null;
	stopLoss: number | null;
	takeProfit: number | null;
	rMultiple: number | null;
	emotionBefore: (typeof EMOTIONS_BEFORE)[number] | null;
	emotionIntensity: number | null;
	followedPlan: boolean | null;
	stopPlaced: boolean | null;
	sizeRespected: boolean | null;
	exitAsPlanned: boolean | null;
};

/**
 * Score d'un trade (enregistré ou en cours d'enregistrement).
 * @param setupRules règles de sa stratégie cochées, ou null sans stratégie
 */
export function scoreOf(
	t: ScoreSource,
	setupRules: { total: number; followed: number } | null = null,
) {
	return scoreTrade({
		closed: t.status === "closed",
		emotionBefore: t.emotionBefore,
		intensity: t.emotionIntensity,
		followedPlan: t.followedPlan,
		stopPlaced: t.stopPlaced,
		sizeRespected: t.sizeRespected,
		exitAsPlanned: t.exitAsPlanned,
		rMultiple: t.rMultiple,
		rTarget: computeRTarget(t.side, t.entryPrice, t.takeProfit, t.stopLoss),
		setupRules,
	});
}

/** @param rules règles de la stratégie choisie (null : pas de stratégie) */
function toRow(input: TradeInput, rules: SetupRule[] | null) {
	const closed = input.status === "closed";
	const r = closed
		? computeR(input.side, input.entryPrice, input.exitPrice, input.stopLoss)
		: null;
	// Un stop renseigné vaut « stop placé », sauf réponse contraire.
	const stopPlaced =
		input.stopPlaced ?? (input.stopLoss !== null ? true : null);
	const followed = followedOf(rules, input.rulesFollowed);
	const score = scoreOf({ ...input, rMultiple: r, stopPlaced }, followed.score);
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
		emotionBefore: input.emotionBefore,
		emotionAfter: input.emotionAfter,
		emotionIntensity: input.emotionIntensity,
		followedPlan: input.followedPlan,
		stopPlaced,
		sizeRespected: input.sizeRespected,
		exitAsPlanned: input.exitAsPlanned,
		setupId: rules ? input.setupId : null,
		rulesFollowed: followed.ids,
		score: score.total,
		scoreDiscipline: score.parts.discipline?.score ?? null,
		scorePsychology: score.parts.psychology?.score ?? null,
		scoreExecution: score.parts.execution?.score ?? null,
	};
}

/** Vérifie que le compte appartient bien à l'utilisateur. */
export async function assertOwnAccount(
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

/** Règles de la stratégie choisie, après avoir vérifié qu'elle est au trader. */
async function setupRulesFor(
	ctx: Context & { session: NonNullable<Context["session"]> },
	setupId: string | null,
) {
	if (!setupId) return null;
	const owned = await ownedSetup(ctx.db, ctx.session.user.id, setupId);
	if (!owned)
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Stratégie introuvable.",
		});
	return owned.rules;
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
	/** Émotion avant le trade, ou « none » pour les trades sans check-in. */
	emotion: z.enum([...EMOTIONS_BEFORE, "none"]).optional(),
	/** Tranche de score, ou « none » pour les trades sans score. */
	score: z.enum(["low", "mid", "high", "none"]).optional(),
	/** Trades marqués de cette erreur. */
	mistake: mistakeName.optional(),
	/** Trades de cette stratégie. */
	setupId: z.uuid().optional(),
	/** Bornes incluses, en jours de l'utilisateur (AAAA-MM-JJ). */
	from: z.iso.date().optional(),
	to: z.iso.date().optional(),
	page: z.number().int().min(1).max(10_000).default(1),
	pageSize: z.number().int().min(1).max(100).default(PAGE_SIZE),
});

function scoreWhere(band: z.infer<typeof listInput>["score"]) {
	switch (band) {
		case "low":
			return sql`${trade.score} < 50`;
		case "mid":
			return sql`${trade.score} >= 50 and ${trade.score} < 75`;
		case "high":
			return sql`${trade.score} >= 75`;
		case "none":
			return isNull(trade.score);
		default:
			return undefined;
	}
}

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
			scoreWhere(input.score),
			input.emotion === "none"
				? isNull(trade.emotionBefore)
				: input.emotion
					? eq(trade.emotionBefore, input.emotion)
					: undefined,
			input.symbol
				? ilike(trade.symbol, `%${escapeLike(input.symbol)}%`)
				: undefined,
			input.setupId ? eq(trade.setupId, input.setupId) : undefined,
			input.mistake
				? sql`exists (select 1 from ${tradeTag} inner join ${tag} on ${tag.id} = ${tradeTag.tagId} where ${tradeTag.tradeId} = ${trade.id} and ${tag.name} = ${input.mistake})`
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
					captures: sql<number>`(select count(*)::int from ${tradeAttachment} where ${tradeAttachment.tradeId} = ${trade.id})`,
					emotionBefore: trade.emotionBefore,
					score: trade.score,
					accountId: tradingAccount.id,
					accountName: tradingAccount.name,
					currency: tradingAccount.currency,
					setupName: setup.name,
				})
				.from(trade)
				.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
				.leftJoin(setup, eq(trade.setupId, setup.id))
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

		const mistakes = await mistakesOf(
			ctx.db,
			rows.map((r) => r.id),
		);
		return {
			items: rows.map((r) => ({
				...r,
				mistakes: mistakes.get(r.id) ?? [],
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
		const [captures, mistakes, owned] = await Promise.all([
			listCaptures(ctx.db, t.id),
			mistakesOf(ctx.db, [t.id]),
			t.setupId ? ownedSetup(ctx.db, ctx.session.user.id, t.setupId) : null,
		]);
		const followed = followedOf(owned?.rules ?? null, t.rulesFollowed);
		const fees = Number(t.fees);
		const pnl = num(t.pnl);
		const prices = {
			entryPrice: num(t.entryPrice),
			stopLoss: num(t.stopLoss),
			takeProfit: num(t.takeProfit),
			rMultiple: num(t.rMultiple),
		};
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
			/** manual, file ou api. */
			source: t.source,
			emotionBefore: t.emotionBefore,
			emotionAfter: t.emotionAfter,
			emotionIntensity: t.emotionIntensity,
			followedPlan: t.followedPlan,
			stopPlaced: t.stopPlaced,
			sizeRespected: t.sizeRespected,
			exitAsPlanned: t.exitAsPlanned,
			setupId: owned ? t.setupId : null,
			rulesFollowed: followed.ids,
			/** Détail du score, critère par critère. */
			score: scoreOf({ ...t, ...prices }, followed.score),
			/** Captures d'écran, servies par /api/captures/:id. */
			captures,
			mistakes: mistakes.get(t.id) ?? [],
		};
	}),

	/** Erreurs proposées : celles du trader (les plus utilisées d'abord), puis les suggestions. */
	mistakes: paidProcedure.query(async ({ ctx }) => {
		const own = await ctx.db
			.select({
				name: tag.name,
				uses: sql<number>`count(${tradeTag.tradeId})::int`,
			})
			.from(tag)
			.leftJoin(tradeTag, eq(tradeTag.tagId, tag.id))
			.where(eq(tag.userId, ctx.session.user.id))
			.groupBy(tag.id)
			.orderBy(desc(sql`count(${tradeTag.tradeId})`), tag.name);
		const known = new Set(own.map((t) => t.name.toLocaleLowerCase("fr")));
		return [
			...own.map((t) => ({ ...t, custom: true })),
			...SUGGESTED_MISTAKES.filter(
				(name) => !known.has(name.toLocaleLowerCase("fr")),
			).map((name) => ({ name, uses: 0, custom: false })),
		];
	}),

	/** Supprime une erreur créée par le trader : elle disparaît de tous ses trades. */
	deleteMistake: paidProcedure
		.input(z.object({ name: mistakeName }))
		.mutation(async ({ ctx, input }) => {
			if (!(await deleteMistake(ctx.db, ctx.session.user.id, input.name)))
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Erreur introuvable.",
				});
			return { name: input.name };
		}),

	/** Retire une capture d'écran (la ligne, puis le fichier). */
	removeCapture: paidProcedure.input(byId).mutation(async ({ ctx, input }) => {
		const owned = await findOwnedCapture(ctx.db, ctx.session.user.id, input.id);
		if (!owned)
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Capture introuvable.",
			});
		await ctx.db
			.delete(tradeAttachment)
			.where(eq(tradeAttachment.id, owned.id));
		await ctx.services.files.remove(owned.storageKey).catch(() => {
			// Le ménage périodique s'en chargera.
		});
		return { id: owned.id };
	}),

	/** Enregistre le trade et renvoie les règles qu'il enfreint. */
	create: paidProcedure.input(tradeInput).mutation(async ({ ctx, input }) => {
		await assertOwnAccount(ctx, input.accountId);
		const userId = ctx.session.user.id;
		const values = toRow(input, await setupRulesFor(ctx, input.setupId));
		const [row] = await ctx.db
			.insert(trade)
			.values({ userId, ...values })
			.returning({ id: trade.id });
		if (!row) throw notFound();
		await setTradeMistakes(ctx.db, userId, row.id, input.mistakes);
		await recordFirstTrade(ctx.db, userId, "manual");
		const violations = input.tz
			? await violationsForTrade(
					ctx.db,
					userId,
					row.id,
					values.openedAt,
					input.tz,
				)
			: [];
		const prop = await propAlertsAfter(ctx, input.accountId, input.tz);
		return { ...row, violations, propAlerts: prop };
	}),

	update: paidProcedure
		.input(z.intersection(tradeInput, byId))
		.mutation(async ({ ctx, input }) => {
			await assertOwnAccount(ctx, input.accountId);
			const userId = ctx.session.user.id;
			const values = toRow(input, await setupRulesFor(ctx, input.setupId));
			const [row] = await ctx.db
				.update(trade)
				.set(values)
				.where(and(eq(trade.id, input.id), eq(trade.userId, userId)))
				.returning({ id: trade.id });
			if (!row) throw notFound();
			await setTradeMistakes(ctx.db, userId, row.id, input.mistakes);
			const violations = input.tz
				? await violationsForTrade(
						ctx.db,
						userId,
						row.id,
						values.openedAt,
						input.tz,
					)
				: [];
			const prop = await propAlertsAfter(ctx, input.accountId, input.tz);
			return { ...row, violations, propAlerts: prop };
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
