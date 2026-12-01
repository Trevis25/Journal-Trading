import { createOpenAI } from "@journal-trading/ai";
import type { Services } from "@journal-trading/api/context";
import { createAuth } from "@journal-trading/auth";
import { createDb } from "@journal-trading/db";
import { type Enqueue, enqueue, startJobs } from "@journal-trading/jobs";
import { createNotificationHub } from "@journal-trading/notifications";
import { createWhop } from "@journal-trading/payments";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db);

/** File de jobs : le serveur ne fait qu'enfiler, le worker consomme. */
export const jobs = await startJobs(ENV.DATABASE_URL);
const enqueueJob: Enqueue = (queue, data, options) =>
	enqueue(jobs, queue, data, options);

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
	config: {
		APP_URL: ENV.APP_URL,
		OPENAI_MODEL: ENV.OPENAI_MODEL,
		IS_DEV: ENV.NODE_ENV === "development",
	},
};
