/**
 * Filtres de la liste des trades, partagés par la page Trades et l'export CSV :
 * le fichier exporté contient exactement les trades affichés.
 */
import {
	tag,
	trade,
	tradeSide,
	tradeTag,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { and, eq, ilike, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { mistakeName } from "./mistakes";
import { EMOTIONS_BEFORE } from "./score";
import { CURRENCIES, escapeLike, timezone, tradeDay } from "./trading";

export const tradeFilters = z.object({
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
});
export type TradeFilters = z.infer<typeof tradeFilters>;

function scoreWhere(band: TradeFilters["score"]) {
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

function resultWhere(result: TradeFilters["result"]) {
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

/** Condition SQL des filtres. La requête doit joindre trading_account. */
export function tradeFilterWhere(userId: string, input: TradeFilters) {
	const day = tradeDay(input.tz);
	return and(
		eq(trade.userId, userId),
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
}
