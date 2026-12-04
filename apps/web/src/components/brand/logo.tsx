import { cn } from "@journal-trading/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { site } from "@/lib/site";

/**
 * Deux bougies sans fond : une perte (corail) et un gain (turquoise), pour
 * l'émotion face à la raison. Couleurs fixes, identiques à `app/icon.svg`,
 * pour que le logo ne change pas avec le thème.
 */
export function LogoMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 32 32"
			aria-hidden="true"
			className={cn("size-8 shrink-0", className)}
		>
			<path
				d="M9.5 2.5v20"
				stroke="#F07A6E"
				strokeWidth="2.2"
				strokeLinecap="round"
			/>
			<rect x="5" y="6" width="9" height="13" rx="1.8" fill="#F07A6E" />
			<path
				d="M22.5 9.5v20"
				stroke="#2BBFAD"
				strokeWidth="2.2"
				strokeLinecap="round"
			/>
			<rect x="18" y="13" width="9" height="13" rx="1.8" fill="#2BBFAD" />
		</svg>
	);
}

export function Logo({
	className,
	href = "/",
}: {
	className?: string;
	href?: Route;
}) {
	return (
		<Link
			href={href}
			className={cn(
				"inline-flex items-center gap-2 font-bold tracking-tight",
				className,
			)}
		>
			<LogoMark />
			<span>{site.name}</span>
		</Link>
	);
}
