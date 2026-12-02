import { recordClientEvent } from "@journal-trading/api/analytics";
import { Hono } from "hono";

import { auth, db } from "../services";

/**
 * Événements de suivi envoyés par le navigateur (POST en text/plain : pas de
 * requête préalable CORS, et l'envoi survit à la fermeture de la page).
 * Toujours 204 : un événement refusé n'est pas une erreur pour le visiteur.
 */
export const track = new Hono();

track.post("/", async (c) => {
	const raw = await c.req.text();
	if (raw.length > 4000) return c.body(null, 204);
	let body: unknown;
	try {
		body = JSON.parse(raw);
	} catch {
		return c.body(null, 204);
	}
	const session = await auth.api
		.getSession({ headers: c.req.raw.headers })
		.catch(() => null);
	await recordClientEvent(db, {
		body,
		userId: session?.user.id ?? null,
		userAgent: c.req.header("user-agent") ?? "",
	});
	return c.body(null, 204);
});
