import { redirect } from "next/navigation";

import { Candles } from "@/components/brand/candles";
import { AppMobileBar, AppSidebar } from "@/components/header";
import { getAppState } from "@/lib/app-state";
import { PlanProvider } from "@/lib/plan";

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
	if (!state.hasAccess || !state.plan) redirect("/abonnement");

	return (
		<PlanProvider plan={state.plan}>
			<div className="flex min-h-svh">
				<AppSidebar />
				<div className="relative isolate flex min-w-0 flex-1 flex-col">
					{/* Décor : bougies japonaises fixes derrière le contenu. */}
					<div className="pointer-events-none fixed inset-y-0 right-0 left-0 -z-10 lg:left-60">
						<Candles opacity={0.22} />
					</div>
					<AppMobileBar />
					<main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
						{children}
					</main>
				</div>
			</div>
		</PlanProvider>
	);
}
