import { cn } from "@journal-trading/ui/lib/utils";
import { ArrowRight, Check, Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonPrimary, card } from "./ui";

/** Petite pastille « Pro » (menu, titres). */
export function ProBadge({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"bg-primary/15 text-primary rounded px-1.5 py-px text-[10px] font-bold tracking-wide uppercase",
				className,
			)}
		>
			Pro
		</span>
	);
}

/** Lien vers le paywall, où l'abonné Essentiel peut passer à Pro. */
export function UpgradeLink({ className }: { className?: string }) {
	return (
		<Link href="/abonnement" className={cn(buttonPrimary, className)}>
			Passer à Pro
			<ArrowRight className="size-4" />
		</Link>
	);
}

/**
 * Fonction réservée à Pro, vue depuis l'offre Essentiel : ce qu'elle fait,
 * et quand c'est possible, le chiffre du trader (`highlight`) pour donner
 * envie de voir la suite.
 */
export function ProLock({
	title,
	description,
	highlight,
	points,
	className,
}: {
	title: string;
	description: ReactNode;
	highlight?: ReactNode;
	points?: string[];
	className?: string;
}) {
	return (
		<section className={cn(card, "p-6 sm:p-8", className)}>
			<div className="flex items-center gap-2">
				<span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-lg">
					<Lock className="size-4" aria-hidden />
				</span>
				<ProBadge />
			</div>
			<h2 className="mt-4 text-xl font-bold text-balance">{title}</h2>
			<p className="text-muted-foreground mt-2 max-w-2xl">{description}</p>
			{highlight && <div className="mt-5">{highlight}</div>}
			{points && points.length > 0 && (
				<ul className="mt-5 grid max-w-2xl gap-2 sm:grid-cols-2">
					{points.map((p) => (
						<li key={p} className="flex gap-2 text-sm">
							<Check className="text-primary mt-0.5 size-4 shrink-0" />
							{p}
						</li>
					))}
				</ul>
			)}
			<div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
				<UpgradeLink />
				<span className="text-muted-foreground text-sm">
					Tu es sur l'offre Essentiel.
				</span>
			</div>
		</section>
	);
}
