import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { OnboardingQuiz } from "@/components/onboarding/quiz";
import { getAppState } from "@/lib/app-state";

export const metadata: Metadata = { title: "Ton profil de trader" };

export default async function OnboardingPage() {
	const state = await getAppState();
	if (!state) redirect("/login");
	// Abonné sans profil (accès accordé avant les questions) : il les remplit
	// d'abord, sinon l'espace connecté le renverrait ici en boucle.
	if (state.hasAccess && state.onboardingDone) redirect("/dashboard");

	const p = state.profile;
	const initial: Record<string, string[]> = p
		? {
				markets: p.markets,
				style: p.style ? [p.style] : [],
				struggles: p.struggles,
				badMonthLoss: p.badMonthLoss ? [p.badMonthLoss] : [],
			}
		: {};

	return (
		<div className="border-input bg-card/90 mx-auto max-w-lg rounded-2xl border p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] backdrop-blur sm:p-8">
			<OnboardingQuiz initial={initial} />
		</div>
	);
}
