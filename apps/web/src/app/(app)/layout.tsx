import { redirect } from "next/navigation";

import Header from "@/components/header";
import { getAppState } from "@/lib/app-state";

/**
 * Espace connecté, réservé aux abonnés (hard paywall).
 * Parcours : pas connecté → /login, onboarding non fait → /onboarding, pas abonné → /abonnement.
 */
export default async function AppLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const state = await getAppState();
	if (!state) redirect("/login");
	if (!state.onboardingDone) redirect("/onboarding");
	if (!state.hasAccess) redirect("/abonnement");

	return (
		<div className="grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
			<Header />
			<main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
				{children}
			</main>
		</div>
	);
}
