import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Paywall } from "@/components/onboarding/paywall";
import { getAppState } from "@/lib/app-state";

export const metadata: Metadata = { title: "Choisis ton offre" };

export default async function AbonnementPage() {
	const state = await getAppState();
	if (!state) redirect("/login");
	// Un abonné Essentiel peut venir ici pour passer à Pro ; un abonné Pro, non.
	if (state.hasAccess && state.plan !== "essentiel") redirect("/dashboard");
	if (!state.onboardingDone) redirect("/onboarding");

	return (
		<Paywall
			isDev={process.env.NODE_ENV === "development"}
			hasTrades={state.hasTrades}
			currentPlan={state.hasAccess ? state.plan : null}
		/>
	);
}
