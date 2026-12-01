import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { OnboardingQuiz } from "@/components/onboarding/quiz";
import { getAppState } from "@/lib/app-state";

export const metadata: Metadata = { title: "Ton profil de trader" };

export default async function OnboardingPage() {
	const state = await getAppState();
	if (!state) redirect("/login");
	if (state.hasAccess) redirect("/dashboard");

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
		<div className="border-border/70 bg-background/90 shadow-primary/10 mx-auto max-w-lg rounded-3xl border p-6 shadow-2xl backdrop-blur sm:p-8">
			<OnboardingQuiz initial={initial} />
		</div>
	);
}
