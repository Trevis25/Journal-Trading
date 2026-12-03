"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
	browserTimezone,
	type Period,
	type ScopeOption,
	scopeOptions,
	storage,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { Segmented, select } from "./ui";

export const PERIODS: { value: Period; label: React.ReactNode }[] = [
	{ value: "30d", label: "30 jours" },
	{ value: "90d", label: "90 jours" },
	{
		value: "ytd",
		label: (
			<>
				{/* Sur mobile, l'année en chiffres tient dans la pastille. */}
				<span className="sm:hidden">{new Date().getFullYear()}</span>
				<span className="hidden sm:inline">Cette année</span>
			</>
		),
	},
	{ value: "all", label: "Tout" },
];

// Mêmes préférences pour le tableau de bord et la page Émotions.
const SCOPE_KEY = "jt.dashboard.scope";
const PERIOD_KEY = "jt.dashboard.period";

/** Comptes affichés et période, mémorisés dans ce navigateur. */
export function useScopeAndPeriod() {
	const trpc = useTRPC();
	const accounts = useQuery(trpc.accounts.list.queryOptions());
	const [tz] = useState(browserTimezone);
	const [scopeKey, setScopeKey] = useState<string | null>(null);
	const [period, setPeriodState] = useState<Period>("all");

	// Lues après le rendu serveur, qui n'a pas accès au stockage local.
	useEffect(() => {
		setScopeKey(storage.get(SCOPE_KEY));
		const p = storage.get(PERIOD_KEY);
		if (PERIODS.some((x) => x.value === p)) setPeriodState(p as Period);
	}, []);

	const options = scopeOptions(accounts.data ?? []);
	const selected: ScopeOption | undefined =
		options.find((o) => o.key === scopeKey) ?? options[0];

	return {
		accounts,
		tz,
		options,
		selected,
		period,
		setScope: (key: string) => {
			setScopeKey(key);
			storage.set(SCOPE_KEY, key);
		},
		setPeriod: (p: Period) => {
			setPeriodState(p);
			storage.set(PERIOD_KEY, p);
		},
	};
}

/** Rangée de filtres au-dessus d'une page : elle s'applique à tout ce qui est en dessous. */
export function ScopeFilters({
	state,
	className,
	withPeriod = true,
}: {
	state: ReturnType<typeof useScopeAndPeriod>;
	className?: string;
	/** Sans période : la page choisit elle-même ses dates (revue de la semaine). */
	withPeriod?: boolean;
}) {
	const { options, selected, period, setScope, setPeriod } = state;
	if (!withPeriod && options.length <= 1) return null;
	return (
		<div className={cn("mb-5 flex flex-wrap items-center gap-2", className)}>
			{options.length > 1 && selected && (
				<select
					aria-label="Comptes affichés"
					className={cn(select, "sm:w-auto sm:min-w-52")}
					value={selected.key}
					onChange={(e) => setScope(e.target.value)}
				>
					{options.map((o) => (
						<option key={o.key} value={o.key}>
							{o.label}
						</option>
					))}
				</select>
			)}
			{withPeriod && (
				<Segmented
					fill
					label="Période"
					value={period}
					onChange={setPeriod}
					options={PERIODS}
				/>
			)}
		</div>
	);
}
