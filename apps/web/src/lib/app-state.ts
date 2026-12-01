import type { AppRouter } from "@journal-trading/api/routers/index";
import type { inferRouterOutputs } from "@trpc/server";
import { headers } from "next/headers";

export type AppState = inferRouterOutputs<AppRouter>["onboarding"]["state"];

function serverUrl() {
	const url =
		process.env.SERVER_URL ?? process.env.NEXT_PUBLIC_SERVER_URL ?? "";
	return url.replace(/\/$/, "");
}

/**
 * Étape du parcours de l'utilisateur connecté (côté serveur, avec ses cookies).
 * Renvoie null s'il n'est pas connecté.
 */
export async function getAppState(): Promise<AppState | null> {
	const cookie = (await headers()).get("cookie") ?? "";
	const res = await fetch(`${serverUrl()}/trpc/onboarding.state`, {
		headers: { cookie },
		cache: "no-store",
	});
	if (res.status === 401) return null;
	if (!res.ok) throw new Error(`onboarding.state: HTTP ${res.status}`);
	const json = (await res.json()) as { result: { data: AppState } };
	return json.result.data;
}
