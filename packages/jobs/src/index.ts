/**
 * File de tâches de fond basée sur pg-boss : les jobs sont stockés dans Postgres
 * (schéma `pgboss`), donc aucune infrastructure supplémentaire (pas de Redis).
 *
 * - Le serveur API *enfile* des jobs (enqueue).
 * - L'app `worker` les *consomme* (voir apps/worker).
 */
import { PgBoss, type SendOptions } from "pg-boss";

export const QUEUES = {
	sendEmail: "send-email",
	processWhopWebhook: "process-whop-webhook",
	aiWeeklyReview: "ai-weekly-review",
	purgeAnalytics: "purge-analytics",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/** Contrat de données de chaque file. */
export type JobPayloads = {
	"send-email": { to: string; subject: string; text: string; html?: string };
	"process-whop-webhook": { eventId: string };
	"ai-weekly-review": { userId?: string };
	"purge-analytics": Record<string, never>;
};

export type Jobs = PgBoss;

/** Démarre pg-boss (crée son schéma au premier lancement) et déclare les files. */
export async function startJobs(databaseUrl: string): Promise<Jobs> {
	const boss = new PgBoss(databaseUrl);
	boss.on("error", (error) => console.error("[jobs]", error));
	await boss.start();
	for (const name of Object.values(QUEUES)) {
		if (!(await boss.getQueue(name))) await boss.createQueue(name);
	}
	return boss;
}

export function enqueue<Q extends QueueName>(
	boss: Jobs,
	queue: Q,
	data: JobPayloads[Q],
	options?: SendOptions,
) {
	return boss.send(queue, data, options);
}

export type Enqueue = <Q extends QueueName>(
	queue: Q,
	data: JobPayloads[Q],
	options?: SendOptions,
) => Promise<string | null>;
