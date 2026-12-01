"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { buttonPrimary } from "./app/ui";
import { Logo } from "./brand/logo";
import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

const NAV: { href: Route; label: string }[] = [
	{ href: "/dashboard", label: "Tableau de bord" },
	{ href: "/journal", label: "Journal" },
	{ href: "/trades", label: "Trades" },
	{ href: "/emotions", label: "Émotions" },
	{ href: "/regles", label: "Règles" },
	{ href: "/comptes", label: "Comptes" },
];

/** En-tête de l'espace connecté : navigation et bouton « Nouveau trade ». */
export default function Header() {
	const pathname = usePathname();
	const mobileNav = useRef<HTMLElement>(null);

	// Sur mobile, le menu défile : on y fait apparaître la page en cours.
	// biome-ignore lint/correctness/useExhaustiveDependencies: à relancer à chaque changement de page.
	useEffect(() => {
		mobileNav.current
			?.querySelector('[aria-current="page"]')
			?.scrollIntoView({ block: "nearest", inline: "center" });
	}, [pathname]);

	const isActive = (href: string) =>
		href === "/trades"
			? pathname === "/trades" ||
				(pathname.startsWith("/trades/") && pathname !== "/trades/nouveau")
			: pathname.startsWith(href);

	const links = NAV.map((item) => (
		<Link
			key={item.href}
			href={item.href}
			aria-current={isActive(item.href) ? "page" : undefined}
			className={cn(
				"rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition",
				isActive(item.href)
					? "bg-primary/10 text-primary"
					: "text-muted-foreground hover:text-foreground",
			)}
		>
			{item.label}
		</Link>
	));

	return (
		<header className="border-border bg-background/85 sticky top-0 z-30 border-b backdrop-blur">
			<div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
				<Logo
					href="/dashboard"
					className="text-sm [&>span]:hidden sm:[&>span]:inline"
				/>
				<nav className="hidden items-center gap-1 lg:flex" aria-label="Menu">
					{links}
				</nav>
				<div className="ml-auto flex items-center gap-2">
					<Link
						href="/trades/nouveau"
						className={cn(buttonPrimary, "h-9 px-3 sm:px-4")}
					>
						<Plus className="size-4" />
						<span className="hidden sm:inline">Nouveau trade</span>
						<span className="sr-only sm:hidden">Nouveau trade</span>
					</Link>
					<ModeToggle />
					<UserMenu />
				</div>
			</div>
			<nav
				ref={mobileNav}
				className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 lg:hidden"
				aria-label="Menu"
			>
				{links}
			</nav>
		</header>
	);
}
