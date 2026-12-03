import { hasPaidAccess } from "@journal-trading/api/access";
import {
	CAPTURE_KEY,
	captureKey,
	captureSlot,
	findOwnedCapture,
	insertCapture,
	MAX_CAPTURE_BYTES,
	MAX_CAPTURES_PER_TRADE,
	sniffImage,
} from "@journal-trading/api/captures";
import { Hono } from "hono";

import { auth, db } from "../services";
import { storage } from "../storage";

export const captures = new Hono();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ajoute une capture à un trade (formulaire multipart : tradeId + file).
 * Le navigateur a déjà réduit et recompressé l'image : ses métadonnées
 * (appareil, position GPS…) ne sont jamais envoyées.
 */
captures.post("/", async (c) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session)
		return c.json({ error: "Connecte-toi pour ajouter une capture." }, 401);
	if (!(await hasPaidAccess(db, session.user.id)))
		return c.json({ error: "Abonnement requis." }, 403);

	const length = Number(c.req.header("content-length") ?? 0);
	if (length > MAX_CAPTURE_BYTES + 64 * 1024)
		return c.json({ error: "Image trop lourde (8 Mo maximum)." }, 413);

	const body = await c.req.parseBody().catch(() => null);
	const tradeId = body?.tradeId;
	const file = body?.file;
	if (
		typeof tradeId !== "string" ||
		!UUID.test(tradeId) ||
		!(file instanceof File)
	)
		return c.json({ error: "Envoi incomplet." }, 400);
	if (file.size > MAX_CAPTURE_BYTES)
		return c.json({ error: "Image trop lourde (8 Mo maximum)." }, 413);

	const bytes = new Uint8Array(await file.arrayBuffer());
	const type = sniffImage(bytes);
	if (!type)
		return c.json(
			{ error: "Ce fichier n'est pas une image (PNG, JPEG ou WebP)." },
			415,
		);

	const slot = await captureSlot(db, session.user.id, tradeId);
	if (!slot) return c.json({ error: "Trade introuvable." }, 404);
	if (slot.used >= MAX_CAPTURES_PER_TRADE)
		return c.json(
			{ error: `${MAX_CAPTURES_PER_TRADE} captures maximum par trade.` },
			409,
		);

	// Fichier d'abord, ligne ensuite : un fichier sans ligne est nettoyé par le ménage.
	const id = crypto.randomUUID();
	const key = captureKey(id, type);
	await storage.write(key, bytes);
	await insertCapture(db, { id, tradeId, storageKey: key, contentType: type });
	return c.json({ id }, 201);
});

/** Affiche une capture, seulement à son propriétaire. */
captures.get("/:id", async (c) => {
	const id = c.req.param("id");
	if (!UUID.test(id)) return c.notFound();
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.text("Unauthorized", 401);
	const row = await findOwnedCapture(db, session.user.id, id);
	if (!row || !CAPTURE_KEY.test(row.storageKey)) return c.notFound();
	const bytes = await storage.read(row.storageKey).catch(() => null);
	if (!bytes) return c.notFound();
	return c.body(bytes, 200, {
		"Content-Type": row.contentType,
		// Une capture ne change jamais : chaque nouvel envoi a son propre identifiant.
		"Cache-Control": "private, max-age=31536000, immutable",
		"X-Content-Type-Options": "nosniff",
		"Content-Security-Policy": "default-src 'none'",
	});
});
