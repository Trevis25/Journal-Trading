import { trpcServer } from "@hono/trpc-server";
import { appRouter } from "@journal-trading/api/routers/index";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import { createContext } from "./context";
import { ENV } from "./env.server";
import { captures } from "./routes/captures";
import { exports } from "./routes/export";
import { notificationsStream } from "./routes/notifications-stream";
import { track } from "./routes/track";
import { webhooks } from "./routes/webhooks";
import { auth } from "./services";

const app = new Hono();

app.use(logger());
app.use(
	"/*",
	cors({
		origin: ENV.CORS_ORIGIN,
		allowMethods: ["GET", "POST", "OPTIONS"],
		allowHeaders: ["Content-Type", "Authorization"],
		credentials: true,
	}),
);

app.on(["POST", "GET"], "/api/auth/*", async (c) => auth.handler(c.req.raw));

app.route("/api/notifications", notificationsStream);
app.route("/api/captures", captures);
app.route("/api/export", exports);
app.route("/api/parcours", track);
app.route("/webhooks", webhooks);

app.use(
	"/trpc/*",
	trpcServer({
		endpoint: "/trpc",
		router: appRouter,
		createContext: (_opts, context) => {
			return createContext({ context });
		},
	}),
);

app.get("/", (c) => {
	return c.text("OK");
});

export default {
	fetch: app.fetch,
	// Les flux SSE restent ouverts : on désactive le timeout d'inactivité de Bun.
	idleTimeout: 0,
};
