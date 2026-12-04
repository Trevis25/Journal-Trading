"use client";

import { createContext, useContext } from "react";

/** Les deux offres (voir packages/api/src/access.ts, qui fait foi côté serveur). */
export type Plan = "essentiel" | "pro";

/** Même valeur que ESSENTIEL_MAX_ACCOUNTS dans packages/api/src/access.ts. */
export const ESSENTIEL_MAX_ACCOUNTS = 1;

/**
 * Offre de l'abonné, lue par le layout de l'espace connecté (côté serveur) :
 * pas d'attente ni de clignotement à l'affichage. Le serveur vérifie de son
 * côté chaque fonction Pro ; ceci ne sert qu'à afficher le bon écran.
 */
const PlanContext = createContext<Plan>("essentiel");

export function PlanProvider({
	plan,
	children,
}: {
	plan: Plan;
	children: React.ReactNode;
}) {
	return <PlanContext value={plan}>{children}</PlanContext>;
}

export function usePlan() {
	const plan = useContext(PlanContext);
	return { plan, isPro: plan === "pro" };
}
