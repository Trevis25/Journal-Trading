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

/**
 * Le compte connecté a-t-il accès à la page de suivi (ADMIN_EMAILS côté serveur) ?
 * null : pas connecté.
 */
export async function getIsAdmin(): Promise<boolean | null> {
	const cookie = (await headers()).get("cookie") ?? "";
	const res = await fetch(`${serverUrl()}/trpc/analytics.isAdmin`, {
		headers: { cookie },
		cache: "no-store",
	});
	if (res.status === 401) return null;
	if (!res.ok) return false;
	const json = (await res.json()) as { result: { data: boolean } };
	return json.result.data === true;
}
