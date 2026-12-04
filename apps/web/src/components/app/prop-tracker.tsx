"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Flag } from "lucide-react";

import { money, percent } from "@/lib/format";
import { usePlan } from "@/lib/plan";
import {
	browserTimezone,
	kindLabel,
	type PropStatusRow,
	type Scope,
} from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { card } from "./ui";

const dayLabel = (day: string) =>
	new Intl.DateTimeFormat("fr-FR", {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	}).format(new Date(`${day}T00:00:00Z`));

/** Suivi des challenges et comptes financés du périmètre (tableau de bord). */
export function PropTracker({
	scope,
	className,
}: {
	scope: Scope;
	className?: string;
}) {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const prop = useQuery({
		...trpc.accounts.prop.queryOptions({ tz: browserTimezone(), scope }),
		// Suivi prop firm : offre Pro seulement.
		enabled: isPro,
	});
	const rows = prop.data ?? [];
	if (!isPro || rows.length === 0) return null;
	return (
		<div className={cn("grid gap-3 lg:grid-cols-2", className)}>
			{rows.map((s) => (
				<PropCard key={s.accountId} status={s} />
			))}
		</div>
	);
}

export function PropStatusPill({ status: s }: { status: PropStatusRow }) {
	if (s.status === "failed" && s.breach)
		return (
			<span className="bg-loss-fill/15 text-loss inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
				<CircleX className="size-3.5" aria-hidden />
				{s.breach.rule === "dailyLoss" ? "Perte du jour" : "Perte max"} dépassée
				le {dayLabel(s.breach.day)}
			</span>
		);
	if (s.status === "passed")
		return (
			<span className="bg-gain-fill/15 text-gain inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
				<CircleCheck className="size-3.5" aria-hidden />
				Objectif atteint
			</span>
		);
	return (
		<span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
			<Flag className="size-3.5" aria-hidden />
			En cours
		</span>
	);
}

/** Jauge : une barre fine, le texte dit tout (la couleur ne fait qu'appuyer). */
function Meter({
	label,
	value,
	detail,
	ratio,
	tone,
}: {
	label: string;
	value: string;
	detail?: string;
	ratio: number;
	tone: "gain" | "loss" | "warn" | "muted";
}) {
	return (
		<div>
			<div className="flex items-baseline justify-between gap-3">
				<p className="text-muted-foreground text-xs font-medium">{label}</p>
				<p className="text-sm font-bold tabular-nums">{value}</p>
			</div>
			{/* La barre double le texte au-dessus et en dessous : inutile de la lire. */}
			<div
				className="bg-muted mt-1.5 h-2 overflow-hidden rounded-full"
				aria-hidden="true"
			>
				<div
					className={cn(
						"h-full rounded-full transition-[width] duration-700",
						tone === "gain" && "bg-gain-fill",
						tone === "loss" && "bg-loss-fill",
						tone === "warn" && "bg-amber-500",
						tone === "muted" && "bg-muted-foreground/40",
					)}
					style={{ width: `${Math.max(ratio > 0 ? 2 : 0, ratio * 100)}%` }}
				/>
			</div>
			{detail && <p className="text-muted-foreground mt-1 text-xs">{detail}</p>}
		</div>
	);
}

const usedTone = (used: number) =>
	used >= 1 ? "loss" : used >= 0.7 ? "warn" : "muted";

function PropCard({ status: s }: { status: PropStatusRow }) {
	const c = s.currency;
	return (
		<section className={cn(card, "p-5")}>
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="min-w-0">
					<p className="truncate font-bold">{s.name}</p>
					<p className="text-muted-foreground text-xs">
						{kindLabel(s.kind)}
						{s.broker && ` · ${s.broker}`} · solde{" "}
						{money(s.balance, c, { decimals: 0 })}
					</p>
				</div>
				<PropStatusPill status={s} />
			</div>

			<div className="mt-4 space-y-4">
				{s.target && (
					<Meter
						label="Objectif de profit"
						value={`${money(s.profit, c, { signed: true, decimals: 0 })} / ${money(s.target.amount, c, { decimals: 0 })}`}
						detail={
							s.target.remaining > 0
								? `Encore ${money(s.target.remaining, c, { decimals: 0 })} à gagner.`
								: "Objectif atteint."
						}
						ratio={s.target.progress}
						tone="gain"
					/>
				)}
				{s.daily && (
					<Meter
						label="Perte max du jour"
						value={`${money(Math.min(0, s.daily.today), c, { decimals: 0 })} / ${money(-s.daily.limit, c, { decimals: 0 })}`}
						detail={
							s.daily.remaining > 0
								? `Tu peux encore perdre ${money(s.daily.remaining, c, { decimals: 0 })} aujourd'hui.`
								: "Limite du jour atteinte : arrête-toi pour aujourd'hui."
						}
						ratio={s.daily.used}
						tone={usedTone(s.daily.used)}
					/>
				)}
				{s.maxLoss && (
					<Meter
						label={
							s.maxLoss.mode === "trailing"
								? "Perte max (suiveuse)"
								: "Perte max du compte"
						}
						value={`plancher ${money(s.maxLoss.floor, c, { decimals: 0 })}`}
						detail={
							s.maxLoss.remaining > 0
								? `Il te reste ${money(s.maxLoss.remaining, c, { decimals: 0 })} avant le plancher.`
								: "Plancher atteint."
						}
						ratio={s.maxLoss.used}
						tone={usedTone(s.maxLoss.used)}
					/>
				)}
				{(s.days.min !== null || s.consistency) && (
					<dl className="border-border flex flex-wrap gap-x-6 gap-y-2 border-t pt-3 text-sm">
						{s.days.min !== null && (
							<div className="flex items-center gap-1.5">
								<dt className="text-muted-foreground">Jours de trading</dt>
								<dd
									className={cn(
										"font-bold tabular-nums",
										s.days.ok && "text-gain",
									)}
								>
									{s.days.count} / {s.days.min}
								</dd>
							</div>
						)}
						{s.consistency && (
							<div className="flex items-center gap-1.5">
								<dt className="text-muted-foreground">Meilleur jour</dt>
								<dd
									className={cn(
										"font-bold tabular-nums",
										!s.consistency.ok && "text-loss",
									)}
								>
									{s.consistency.share === null
										? "—"
										: percent(s.consistency.share)}{" "}
									<span className="text-muted-foreground font-normal">
										du profit (max {s.consistency.max} %)
									</span>
								</dd>
							</div>
						)}
					</dl>
				)}
			</div>
			<p className="text-muted-foreground mt-4 text-[11px]">
				Calculé sur tes trades clôturés : une perte en cours n'est pas comptée.
			</p>
		</section>
	);
}

/** Résumé d'une ligne pour la carte du compte (page Comptes). */
export function PropSummary({ status: s }: { status: PropStatusRow }) {
	const c = s.currency;
	const parts: string[] = [];
	if (s.target && s.target.remaining > 0)
		parts.push(
			`objectif : encore ${money(s.target.remaining, c, { decimals: 0 })}`,
		);
	if (s.daily && s.status !== "failed")
		parts.push(
			`aujourd'hui : ${money(s.daily.remaining, c, { decimals: 0 })} de marge`,
		);
	if (s.maxLoss && s.status !== "failed")
		parts.push(
			`plancher : ${money(s.maxLoss.remaining, c, { decimals: 0 })} de marge`,
		);
	return (
		<div className="mt-4 space-y-2">
			<PropStatusPill status={s} />
			{s.target && (
				<div className="bg-muted h-1.5 overflow-hidden rounded-full">
					<div
						className="bg-gain-fill h-full rounded-full"
						style={{ width: `${s.target.progress * 100}%` }}
					/>
				</div>
			)}
			{parts.length > 0 && (
				<p className="text-muted-foreground text-xs first-letter:uppercase">
					{parts.join(" · ")}
				</p>
			)}
		</div>
	);
}
