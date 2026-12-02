import type { Metadata } from "next";

import { CandleBackdrop } from "@/components/brand/candles";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { robots: { index: false } };

/** Parcours d'après-inscription : questions → diagnostic → paywall. Sans distraction. */
export default function OnboardingLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="relative isolate min-h-svh">
			<CandleBackdrop opacity={0.3} className="fixed" />
			<header className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
				<Logo className="text-base text-white" />
			</header>
			<main className="mx-auto w-full max-w-5xl px-4 pt-4 pb-16 sm:px-6">
				{children}
			</main>
		</div>
	);
}
