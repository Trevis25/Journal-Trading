import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { SignupLink } from "@/components/tracking";
import { site } from "@/lib/site";

const SECTIONS: { href: Route; label: string }[] = [
	{ href: "/#emotions" as Route, label: "Coût des émotions" },
	{ href: "/#analyses" as Route, label: "Analyses" },
	{ href: "/#fonctionnalites" as Route, label: "Fonctionnalités" },
	{ href: "/#faq" as Route, label: "FAQ" },
];

/** En-tête flottant de la landing et des pages légales : reste visible au défilement. */
export function SiteHeader() {
	return (
		<header className="fixed inset-x-0 top-0 z-30 px-3 pt-3 sm:px-4">
			<div className="nav-float border-input/70 bg-sidebar/70 mx-auto flex h-14 max-w-6xl items-center gap-8 rounded-2xl border pr-2 pl-4 backdrop-blur-md">
				<Logo className="text-base text-white [&_svg]:size-7" />
				<nav
					aria-label="Sections"
					className="hidden gap-6 text-sm font-medium whitespace-nowrap lg:flex"
				>
					{SECTIONS.map((s) => (
						<Link
							key={s.href}
							href={s.href}
							className="text-foreground/70 hover:text-foreground transition-colors"
						>
							{s.label}
						</Link>
					))}
				</nav>
				<div className="ml-auto flex items-center gap-1 sm:gap-2">
					<Link
						href="/login?mode=signin"
						className="hover:text-foreground hidden px-3 py-2 text-sm font-semibold transition-colors sm:inline"
					>
						Se connecter
					</Link>
					<SignupLink
						location="header"
						className="group btn-glow bg-primary inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-sm font-semibold text-white"
					>
						{site.cta}
						<ArrowRight className="hidden size-4 transition-transform duration-300 group-hover:translate-x-0.5 sm:block" />
					</SignupLink>
				</div>
			</div>
		</header>
	);
}
