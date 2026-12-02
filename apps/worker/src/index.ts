/**
 * Worker : consomme les files pg-boss (e-mails, webhooks Whop, analyses IA planifiées).
 * Lancer en local : `bun run dev:worker` (ou `bun run dev` pour tout lancer).
 */
import "varlock/auto-load";

import { createDb } from "@journal-trading/db";
import {
	type Enqueue,
	enqueue,
	type JobPayloads,
	QUEUES,
	startJobs,
} from "@journal-trading/jobs";
import { createMailer } from "@journal-trading/notifications";
import { sql } from "drizzle-orm";

import { ENV } from "./env";
import { processWhopWebhook } from "./handlers/whop";

const db = createDb(ENV);
const boss = await startJobs(ENV.DATABASE_URL);
const enqueueJob: Enqueue = (queue, data, options) =>
	enqueue(boss, queue, data, options);
const mailer = createMailer(ENV);

await boss.work<JobPayloads["send-email"]>(QUEUES.sendEmail, async ([job]) => {
	if (job) await mailer.send(job.data);
});

await boss.work<JobPayloads["process-whop-webhook"]>(
	QUEUES.processWhopWebhook,
	async ([job]) => {
		if (job)
			await processWhopWebhook({ db, enqueue: enqueueJob }, job.data.eventId);
	},
);

await boss.work<JobPayloads["ai-weekly-review"]>(
	QUEUES.aiWeeklyReview,
	async () => {
		// TODO : pour chaque abonné actif, générer un bilan hebdomadaire avec le coach IA,
		// l'enregistrer dans ai_insight puis notifier ("ai.weekly_review_ready").
	},
);

// Suivi des inscriptions : les visites anonymes sont gardées 25 mois au plus
// (politique de confidentialité). Le parcours des inscrits part avec leur compte.
await boss.work(QUEUES.purgeAnalytics, async () => {
	await db.execute(
		sql`delete from funnel_event where user_id is null and at < now() - interval '25 months'`,
	);
});
await boss.schedule(
	QUEUES.purgeAnalytics,
	"30 3 * * *",
	{},
	{ tz: "Europe/Paris" },
);

// Bilan IA chaque lundi à 7 h (heure de Paris).
await boss.schedule(
	QUEUES.aiWeeklyReview,
	"0 7 * * 1",
	{},
	{ tz: "Europe/Paris" },
);

console.log("[worker] prêt, files :", Object.values(QUEUES).join(", "));

const shutdown = async () => {
	await boss.stop();
	await db.$client.end();
	process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
