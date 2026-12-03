import { createOpenAI } from "@journal-trading/ai";
import type { Services } from "@journal-trading/api/context";
import { createAuth } from "@journal-trading/auth";
import { createDb } from "@journal-trading/db";
import { type Enqueue, enqueue, startJobs } from "@journal-trading/jobs";
import { createNotificationHub } from "@journal-trading/notifications";
import { createWhop } from "@journal-trading/payments";

import { ENV } from "./env.server";
import { startCaptureSweep, storage } from "./storage";

export const db = createDb(ENV);
startCaptureSweep(db);

/** File de jobs : le serveur ne fait qu'enfiler, le worker consomme. */
export const jobs = await startJobs(ENV.DATABASE_URL);
const enqueueJob: Enqueue = (queue, data, options) =>
	enqueue(jobs, queue, data, options);

const escapeHtml = (s: string) =>
	s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const auth = createAuth(ENV, db, [], {
	// E-mail « mot de passe oublié », envoyé par le worker (Mailpit en local).
	sendResetPassword: async ({ email, name, url }) => {
		const hello = name ? `Bonjour ${name},` : "Bonjour,";
		await enqueueJob("send-email", {
			to: email,
			subject: "Choisis un nouveau mot de passe",
			text: `${hello}\n\nTu as demandé à changer ton mot de passe sur Journal Trading. Ouvre ce lien pour en choisir un nouveau (valable 1 heure) :\n${url}\n\nSi tu n'as rien demandé, ignore cet e-mail : ton mot de passe ne change pas.`,
			html: `<p>${escapeHtml(hello)}</p><p>Tu as demandé à changer ton mot de passe sur Journal Trading.</p><p><a href="${escapeHtml(url)}" style="display:inline-block;background:#6e6cf5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Choisir un nouveau mot de passe</a></p><p style="color:#666;font-size:13px">Ce lien est valable 1 heure. Si tu n'as rien demandé, ignore cet e-mail : ton mot de passe ne change pas.</p>`,
		});
	},
});

/** Diffusion temps réel des notifications (LISTEN/NOTIFY → SSE). */
export const notificationHub = await createNotificationHub(ENV.DATABASE_URL);

export const services: Services = {
	enqueue: enqueueJob,
	whop: ENV.WHOP_API_KEY
		? createWhop({
				WHOP_API_KEY: ENV.WHOP_API_KEY,
				WHOP_ENVIRONMENT: ENV.WHOP_ENVIRONMENT,
			})
		: null,
	openai: ENV.OPENAI_API_KEY
		? createOpenAI({ OPENAI_API_KEY: ENV.OPENAI_API_KEY })
		: null,
	files: { remove: storage.remove },
	config: {
		APP_URL: ENV.APP_URL,
		OPENAI_MODEL: ENV.OPENAI_MODEL,
		IS_DEV: ENV.NODE_ENV === "development",
		ADMIN_EMAILS: (ENV.ADMIN_EMAILS ?? "")
			.split(",")
			.map((e) => e.trim().toLowerCase())
			.filter(Boolean),
	},
};
