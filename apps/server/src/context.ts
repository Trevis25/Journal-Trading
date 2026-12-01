import type { Context as ApiContext } from "@journal-trading/api/context";
import type { Context as HonoContext } from "hono";

import { auth, db, services } from "./services";

export type CreateContextOptions = {
	context: HonoContext;
};

export async function createContext({
	context,
}: CreateContextOptions): Promise<ApiContext> {
	const session = await auth.api.getSession({
		headers: context.req.raw.headers,
	});
	return {
		db,
		session,
		services,
	};
}

export type Context = Awaited<ReturnType<typeof createContext>>;
