/**
 * Étiquettes d'erreurs : ce qui a mal tourné dans l'exécution d'un trade
 * (« Stop déplacé », « Sortie trop tôt »…). Elles complètent le check-in
 * émotionnel sans le répéter : pas de « FOMO » ici, c'est une émotion.
 * Stockées dans les tables tag / trade_tag, une étiquette par nom et par trader.
 */
import type { Database } from "@journal-trading/db";
import { tag, tradeTag } from "@journal-trading/db/schema/index";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

/** Proposées à tout le monde ; chacun peut ajouter les siennes. */
export const SUGGESTED_MISTAKES = [
	"Entrée trop tôt",
	"Entrée en retard",
	"Sortie trop tôt",
	"Sortie trop tard",
	"Stop déplacé",
	"Position perdante renforcée",
	"Contre la tendance",
	"Pendant une annonce",
	"Sans confirmation",
	"Trop de trades",
] as const;

export const MAX_MISTAKES_PER_TRADE = 8;

export const mistakeName = z
	.string()
	.trim()
	.min(1)
	.max(40, "40 caractères maximum.")
	.transform((s) => s.replace(/\s+/g, " "));

export const mistakesInput = z
	.array(mistakeName)
	.max(MAX_MISTAKES_PER_TRADE)
	.default([]);

const keyOf = (name: string) => name.toLocaleLowerCase("fr");

/**
 * Remplace les erreurs d'un trade. Une étiquette existante est reprise même si
 * la casse diffère (« stop déplacé » = « Stop déplacé ») ; sinon elle est créée.
 */
export async function setTradeMistakes(
	db: Database,
	userId: string,
	tradeId: string,
	names: string[],
) {
	const wanted = new Map<string, string>();
	for (const n of names) if (!wanted.has(keyOf(n))) wanted.set(keyOf(n), n);

	await db.delete(tradeTag).where(eq(tradeTag.tradeId, tradeId));
	if (wanted.size === 0) return;

	const existing = await db
		.select({ id: tag.id, name: tag.name })
		.from(tag)
		.where(eq(tag.userId, userId));
	const byKey = new Map(existing.map((t) => [keyOf(t.name), t.id]));
	const missing = [...wanted].filter(([k]) => !byKey.has(k)).map(([, n]) => n);
	if (missing.length) {
		const created = await db
			.insert(tag)
			.values(missing.map((name) => ({ userId, name })))
			.onConflictDoNothing()
			.returning({ id: tag.id, name: tag.name });
		for (const t of created) byKey.set(keyOf(t.name), t.id);
	}
	const ids = [...wanted.keys()]
		.map((k) => byKey.get(k))
		.filter((id): id is string => !!id);
	if (ids.length)
		await db
			.insert(tradeTag)
			.values(ids.map((tagId) => ({ tradeId, tagId })))
			.onConflictDoNothing();
}

/** Erreurs de plusieurs trades, par trade. */
export async function mistakesOf(db: Database, tradeIds: string[]) {
	const out = new Map<string, string[]>();
	if (tradeIds.length === 0) return out;
	const rows = await db
		.select({ tradeId: tradeTag.tradeId, name: tag.name })
		.from(tradeTag)
		.innerJoin(tag, eq(tradeTag.tagId, tag.id))
		.where(inArray(tradeTag.tradeId, tradeIds))
		.orderBy(tag.name);
	for (const r of rows)
		out.set(r.tradeId, [...(out.get(r.tradeId) ?? []), r.name]);
	return out;
}

/** Supprime une étiquette de l'utilisateur (et la retire de tous ses trades). */
export async function deleteMistake(
	db: Database,
	userId: string,
	name: string,
) {
	const [row] = await db
		.delete(tag)
		.where(and(eq(tag.userId, userId), eq(tag.name, name)))
		.returning({ id: tag.id });
	return !!row;
}
