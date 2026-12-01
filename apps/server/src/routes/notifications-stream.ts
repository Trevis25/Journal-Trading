import { Hono } from "hono";
import { streamSSE } from "hono/streaming";

import { auth, notificationHub } from "../services";

export const notificationsStream = new Hono();

/**
 * Flux temps réel des notifications (Server-Sent Events).
 * Côté front : `new EventSource(`${SERVER_URL}/api/notifications/stream`, { withCredentials: true })`
 * puis, à chaque événement `notification`, invalider la requête tRPC notifications.list.
 */
notificationsStream.get("/stream", async (c) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session) return c.text("Unauthorized", 401);

	return streamSSE(c, async (stream) => {
		const unsubscribe = notificationHub.subscribe(session.user.id, (signal) => {
			void stream.writeSSE({
				event: "notification",
				data: JSON.stringify(signal),
			});
		});
		stream.onAbort(unsubscribe);

		// Ping régulier pour garder la connexion ouverte derrière un proxy.
		while (!stream.aborted) {
			await stream.writeSSE({ event: "ping", data: "" });
			await stream.sleep(25_000);
		}
		unsubscribe();
	});
});
