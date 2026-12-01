import { cn } from "@journal-trading/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { site } from "@/lib/site";

export function LogoMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 32 32"
			aria-hidden="true"
			className={cn("size-8 shrink-0", className)}
		>
			<rect width="32" height="32" rx="8" className="fill-primary" />
			<path
				d="M6 21l5-6 4 3 4-8 3 4 4-3"
				fill="none"
				stroke="white"
				strokeWidth="2.6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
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
