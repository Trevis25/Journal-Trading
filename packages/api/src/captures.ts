/**
 * Captures d'écran des trades (graphique à l'entrée, à la sortie…).
 * Les fichiers sont sur le disque du serveur (apps/server/src/storage.ts) ;
 * la table trade_attachment fait le lien avec le trade et son propriétaire.
 */
import type { Database } from "@journal-trading/db";
import { trade, tradeAttachment } from "@journal-trading/db/schema/index";
import { and, asc, count, eq, inArray } from "drizzle-orm";

/** Assez pour l'entrée, la gestion et la sortie, sur deux unités de temps. */
export const MAX_CAPTURES_PER_TRADE = 6;

/** Taille maximale d'une capture reçue (déjà compressée par le navigateur). */
export const MAX_CAPTURE_BYTES = 8 * 1024 * 1024;

export const CAPTURE_TYPES = {
	"image/webp": "webp",
	"image/jpeg": "jpg",
	"image/png": "png",
} as const;
export type CaptureType = keyof typeof CAPTURE_TYPES;

/** Type réel d'une image d'après ses premiers octets (on ne croit pas l'extension). */
export function sniffImage(bytes: Uint8Array): CaptureType | null {
	const ascii = (from: number, to: number) =>
		String.fromCharCode(...bytes.subarray(from, to));
	if (bytes.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
		return "image/webp";
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
		return "image/jpeg";
	if (
		bytes[0] === 0x89 &&
		ascii(1, 4) === "PNG" &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a
	)
		return "image/png";
	return null;
}

/** Chemin du fichier, relatif au dossier des envois. Seul format accepté à la lecture. */
export const captureKey = (id: string, type: CaptureType) =>
	`captures/${id}.${CAPTURE_TYPES[type]}`;
export const CAPTURE_KEY = /^captures\/[0-9a-f-]{36}\.(webp|jpg|png)$/;

/** Le trade appartient-il à l'utilisateur, et combien de captures a-t-il déjà ? */
export async function captureSlot(
	db: Database,
	userId: string,
	tradeId: string,
) {
	const [owned] = await db
		.select({ id: trade.id })
		.from(trade)
		.where(and(eq(trade.id, tradeId), eq(trade.userId, userId)));
	if (!owned) return null;
	const [row] = await db
		.select({ n: count() })
		.from(tradeAttachment)
		.where(eq(tradeAttachment.tradeId, tradeId));
	return { used: row?.n ?? 0 };
}

export async function insertCapture(
	db: Database,
	values: {
		id: string;
		tradeId: string;
		storageKey: string;
		contentType: string;
	},
) {
	await db.insert(tradeAttachment).values(values);
}

/** Une capture de l'utilisateur (null si elle n'existe pas ou n'est pas à lui). */
export async function findOwnedCapture(
	db: Database,
	userId: string,
	id: string,
) {
	const [row] = await db
		.select({
			id: tradeAttachment.id,
			storageKey: tradeAttachment.storageKey,
			contentType: tradeAttachment.contentType,
		})
		.from(tradeAttachment)
		.innerJoin(trade, eq(tradeAttachment.tradeId, trade.id))
		.where(and(eq(tradeAttachment.id, id), eq(trade.userId, userId)));
	return row ?? null;
}

/** Captures d'un trade, dans l'ordre d'ajout. */
export function listCaptures(db: Database, tradeId: string) {
	return db
		.select({ id: tradeAttachment.id })
		.from(tradeAttachment)
		.where(eq(tradeAttachment.tradeId, tradeId))
		.orderBy(asc(tradeAttachment.createdAt));
}

/** Parmi ces fichiers, ceux qui sont encore rattachés à un trade (pour le ménage). */
export async function knownCaptureKeys(db: Database, keys: string[]) {
	if (keys.length === 0) return new Set<string>();
	const rows = await db
		.select({ key: tradeAttachment.storageKey })
		.from(tradeAttachment)
		.where(inArray(tradeAttachment.storageKey, keys));
	return new Set(rows.map((r) => r.key));
}
