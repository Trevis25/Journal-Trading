import { trade, tradingAccount } from "@journal-trading/db/schema/index";
import { and, eq, type SQL, sql } from "drizzle-orm";
import { z } from "zod";

/** Devises proposées pour un compte de trading. */
export const CURRENCIES = [
	"USD",
	"EUR",
	"GBP",
	"CHF",
	"CAD",
	"AUD",
	"JPY",
] as const;

/**
 * Fuseau horaire IANA du navigateur (« Europe/Paris »…).
 * Les « jours » de trading (calendrier, courbe) sont ceux de l'utilisateur, pas ceux du serveur.
 */
export const timezone = z
	.string()
	.min(1)
	.max(64)
	.refine((tz) => {
		try {
			new Intl.DateTimeFormat("en-US", { timeZone: tz });
			return true;
		} catch {
			return false;
		}
	}, "Fuseau horaire inconnu");

/**
 * Périmètre des statistiques : un compte précis, ou tous les comptes d'une même devise.
 * On n'additionne jamais des dollars et des euros.
 */
export const scope = z.union([
	z.object({ accountId: z.uuid() }),
	z.object({ currency: z.enum(CURRENCIES) }),
]);
export type Scope = z.infer<typeof scope>;

/** Filtre SQL du périmètre. La requête doit joindre trading_account. */
export function scopeWhere(userId: string, s: Scope): SQL | undefined {
	return and(
		eq(trade.userId, userId),
		"accountId" in s
			? eq(trade.accountId, s.accountId)
			: eq(tradingAccount.currency, s.currency),
	);
}

/** Moment qui date le trade : sa clôture, ou son ouverture s'il n'a pas d'heure de clôture. */
export const tradeMoment = sql`coalesce(${trade.closedAt}, ${trade.openedAt})`;

/** Jour du trade (type date) dans le fuseau de l'utilisateur. */
export const tradeDay = (tz: string) =>
	sql`((${tradeMoment} at time zone ${tz})::date)`;

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Échappe %, _ et \ pour une recherche ILIKE sur un texte saisi par l'utilisateur. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const CURRENCY_CODES = new Set([
	"USD",
	"EUR",
	"GBP",
	"JPY",
	"CHF",
	"CAD",
	"AUD",
	"NZD",
	"SEK",
	"NOK",
	"DKK",
	"PLN",
	"HUF",
	"CZK",
	"TRY",
	"ZAR",
	"MXN",
	"SGD",
	"HKD",
	"CNH",
]);

/**
 * Marché probable d'un symbole importé (« NAS100 » → indices, « EURUSD.r » → forex).
 * Null si on ne sait pas : le trader pourra le préciser.
 */
export function guessAssetClass(
	symbol: string,
): "forex" | "indices" | "crypto" | "commodities" | null {
	const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
	if (/^(BTC|ETH|XRP|SOL|LTC|ADA|DOGE|BNB|DOT|AVAX|LINK)/.test(s))
		return "crypto";
	if (
		/^(XAU|XAG|XPT|XPD|XTI|XBR|GOLD|SILVER|USOIL|UKOIL|WTI|BRENT|NGAS|OIL)/.test(
			s,
		)
	)
		return "commodities";
	if (
		/^(NAS|NDX|US30|US100|US500|US2000|SPX|SP500|DJ|DOW|GER|DE30|DE40|DAX|UK100|FTSE|FRA40|CAC|EU50|STOXX|JP225|NIKKEI|JPN|HK50|AUS200|ESP35|IT40)/.test(
			s,
		)
	)
		return "indices";
	if (
		s.length >= 6 &&
		CURRENCY_CODES.has(s.slice(0, 3)) &&
		CURRENCY_CODES.has(s.slice(3, 6))
	)
		return "forex";
	return null;
}
