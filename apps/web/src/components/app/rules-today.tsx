"use client";

import type { RuleLevel } from "@journal-trading/api/rules";
import { cn } from "@journal-trading/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	CircleCheck,
	Info,
	OctagonX,
	ShieldCheck,
	TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { usePlan } from "@/lib/plan";
import { browserTimezone } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { card } from "./ui";

/** Icône + libellé : la couleur n'est jamais seule à dire l'état. */
export const LEVEL: Record<
	RuleLevel,
	{ icon: typeof Info; label: string; tone: string }
> = {
	ok: { icon: CircleCheck, label: "OK", tone: "text-gain" },
	warning: {
		icon: TriangleAlert,
		label: "Attention",
		tone: "text-amber-700 dark:text-amber-300",
	},
	stop: { icon: OctagonX, label: "Stop", tone: "text-loss" },
	info: { icon: Info, label: "Rappel", tone: "text-muted-foreground" },
};

export function LevelIcon({ level }: { level: RuleLevel }) {
	const { icon: Icon, label, tone } = LEVEL[level];
	return (
		<span className={cn("inline-flex shrink-0", tone)} title={label}>
			<Icon className="size-4" aria-hidden="true" />
			<span className="sr-only">{label} :</span>
		</span>
	);
}

/**
 * Où en sont tes règles maintenant. `variant="banner"` : seulement ce qui doit
 * t'arrêter (stop ou attention), pour le formulaire de trade.
 */
export function RulesToday({
	variant = "card",
	className,
}: {
	variant?: "card" | "banner" | "plain";
	className?: string;
}) {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const [tz] = useState(browserTimezone);
	const today = useQuery({
		...trpc.rules.today.queryOptions({ tz }),
		refetchInterval: 60_000,
		enabled: isPro,
	});
	const items = today.data ?? [];
	// Règles et alertes : offre Pro seulement.
	if (!isPro) return null;

	if (variant === "banner") {
		const urgent = items.filter(
			(s) => s.level === "stop" || s.level === "warning",
		);
		if (!urgent.length) return null;
		const stop = urgent.some((s) => s.level === "stop");
		return (
			<div
				role="alert"
				className={cn(
					"rounded-2xl border px-4 py-3",
					stop
						? "border-loss-fill/40 bg-loss-fill/5"
						: "border-amber-500/40 bg-amber-500/5",
					className,
				)}
			>
				<p
					className={cn(
						"font-bold",
						stop ? "text-loss" : "text-amber-800 dark:text-amber-300",
					)}
				>
					{stop
						? "Tes règles te disent d'arrêter pour l'instant"
						: "Attention à tes règles"}
				</p>
				<ul className="mt-1 space-y-1 text-sm">
					{urgent.map((s) => (
						<li key={s.ruleId} className="flex items-start gap-2">
							<span className="mt-0.5">
								<LevelIcon level={s.level} />
							</span>
							<span>{s.message}</span>
						</li>
					))}
				</ul>
			</div>
		);
	}

	if (!today.isSuccess) return null;
	if (!items.length) {
		return variant === "plain" ? (
			<p className="text-muted-foreground text-sm">
				Tu n'as pas encore de règles.{" "}
				<Link
					href="/regles"
					className="text-primary font-semibold hover:underline"
				>
					Définis-les
				</Link>{" "}
				: l'app te préviendra avant que tu ne les enfreignes.
			</p>
		) : null;
	}

	const list = (
		<ul className="space-y-2">
			{items.map((s) => (
				<li key={s.ruleId} className="flex items-start gap-2.5">
					<span className="mt-0.5">
						<LevelIcon level={s.level} />
					</span>
					<span className="min-w-0 text-sm">
						<span className="font-semibold">{s.description}</span>
						<span className="text-muted-foreground block text-xs">
							{s.message}
						</span>
					</span>
				</li>
			))}
		</ul>
	);

	if (variant === "plain") return list;

	return (
		<section className={cn(card, "p-5", className)}>
			<div className="mb-3 flex items-center justify-between gap-3">
				<h2 className="flex items-center gap-2 font-bold">
					<ShieldCheck className="text-primary size-5" />
					Tes règles aujourd'hui
				</h2>
				<Link
					href="/regles"
					className="text-primary text-sm font-semibold hover:underline"
				>
					Gérer
				</Link>
			</div>
			{list}
		</section>
	);
}
