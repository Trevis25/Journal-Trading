import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Paywall } from "@/components/onboarding/paywall";
import { getAppState } from "@/lib/app-state";

export const metadata: Metadata = { title: "Choisis ton offre" };

export default async function AbonnementPage() {
	const state = await getAppState();
	if (!state) redirect("/login");
	if (state.hasAccess) redirect("/dashboard");
	if (!state.onboardingDone) redirect("/onboarding");

	return (
		<Paywall
			isDev={process.env.NODE_ENV === "development"}
			hasTrades={state.hasTrades}
		/>
	);
}
