import { Client } from "pg";

import { NOTIFICATION_CHANNEL, type NotificationSignal } from "./types";

type Listener = (signal: NotificationSignal) => void;

/**
 * Écoute le canal Postgres `notifications` (une seule connexion par process serveur)
 * et redistribue chaque signal aux abonnés SSE de l'utilisateur concerné.
 * Fonctionne même si la notification a été créée par un autre process (le worker).
 */
export async function createNotificationHub(databaseUrl: string) {
	const subscribers = new Map<string, Set<Listener>>();
	const client = new Client({ connectionString: databaseUrl });

	client.on("notification", (message) => {
		if (message.channel !== NOTIFICATION_CHANNEL || !message.payload) return;
		try {
			const signal = JSON.parse(message.payload) as NotificationSignal;
			for (const listener of subscribers.get(signal.userId) ?? [])
				listener(signal);
		} catch (error) {
			console.error("[notifications] payload invalide", error);
		}
	});
	client.on("error", (error) =>
		console.error("[notifications] connexion LISTEN", error),
	);

	await client.connect();
	await client.query(`LISTEN ${NOTIFICATION_CHANNEL}`);

	return {
		subscribe(userId: string, listener: Listener) {
			const set = subscribers.get(userId) ?? new Set<Listener>();
			set.add(listener);
			subscribers.set(userId, set);
			return () => {
				set.delete(listener);
				if (set.size === 0) subscribers.delete(userId);
			};
		},
		close: () => client.end(),
	};
}

export type NotificationHub = Awaited<ReturnType<typeof createNotificationHub>>;
