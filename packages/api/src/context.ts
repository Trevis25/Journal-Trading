import type { Session } from "@journal-trading/auth";
import type { Database } from "@journal-trading/db";
import type { Enqueue } from "@journal-trading/jobs";
import type { WhopClient } from "@whop/sdk";
import type OpenAI from "openai";

/** Services partagés, construits une fois au démarrage du serveur (apps/server/src/services.ts). */
export type Services = {
	enqueue: Enqueue;
	/** null tant que WHOP_API_KEY n'est pas configurée. */
	whop: WhopClient | null;
	/** null tant que OPENAI_API_KEY n'est pas configurée. */
	openai: OpenAI | null;
	config: {
		APP_URL: string;
		OPENAI_MODEL: string;
		WHOP_PLAN_ID?: string;
	};
};

export type Context = {
	session: Session | null;
	db: Database;
	services: Services;
};
