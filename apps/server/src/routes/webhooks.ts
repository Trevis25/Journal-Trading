import { webhookEvent } from "@journal-trading/db/schema/index";
import { verifyWhopWebhook } from "@journal-trading/payments";
import { Hono } from "hono";

import { ENV } from "../env.server";
import { db, services } from "../services";

export const webhooks = new Hono();

/**
 * Webhook Whop. On vérifie la signature, on stocke l'événement (dédoublonné par
 * `webhook-id`) puis on répond 200 tout de suite : Whop exige une réponse en moins
 * de 5 s. Le traitement se fait dans le worker (file `process-whop-webhook`).
 */
webhooks.post("/whop", async (c) => {
	if (!ENV.WHOP_WEBHOOK_SECRET) return c.text("Webhook non configuré", 503);

	const rawBody = await c.req.text();
	let event: ReturnType<typeof verifyWhopWebhook>;
	try {
		event = verifyWhopWebhook(rawBody, c.req.header(), ENV.WHOP_WEBHOOK_SECRET);
	} catch {
		return c.text("Signature invalide", 401);
	}

	const eventId = c.req.header("webhook-id") ?? event.id;
	const [stored] = await db
		.insert(webhookEvent)
		.values({ id: eventId, provider: "whop", type: event.type, payload: event })
		.onConflictDoNothing()
		.returning({ id: webhookEvent.id });

	if (stored)
		await services.enqueue("process-whop-webhook", { eventId: stored.id });
	return c.text("ok");
});
