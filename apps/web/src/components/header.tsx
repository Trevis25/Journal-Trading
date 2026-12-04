"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	Activity,
	CalendarCheck,
	Crosshair,
	HardDriveDownload,
	LayoutDashboard,
	Lightbulb,
	List,
	LogOut,
	NotebookPen,
	Plus,
	ShieldCheck,
	Upload,
	Wallet,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { usePlan } from "@/lib/plan";
import { browserTimezone } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { ProBadge } from "./app/pro-lock";
import { LevelIcon } from "./app/rules-today";
import { buttonPrimary } from "./app/ui";
import { Logo, LogoMark } from "./brand/logo";

/** `pro` : réservé à l'offre Pro (pastille dans le menu pour l'offre Essentiel). */
const NAV: { href: Route; label: string; icon: typeof List; pro?: true }[] = [
	{ href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
	{ href: "/journal", label: "Journal", icon: NotebookPen },
	{
		href: "/revue",
		label: "Revue de la semaine",
		icon: CalendarCheck,
		pro: true,
	},
	{ href: "/trades", label: "Trades", icon: List },
	{ href: "/strategies", label: "Stratégies", icon: Crosshair },
	{ href: "/emotions", label: "Coût des émotions", icon: Activity },
	{ href: "/analyses", label: "Analyses", icon: Lightbulb, pro: true },
	{ href: "/regles", label: "Règles", icon: ShieldCheck, pro: true },
	{ href: "/comptes", label: "Comptes", icon: Wallet },
	{ href: "/import", label: "Importer", icon: Upload },
	{ href: "/donnees", label: "Mes données", icon: HardDriveDownload },
];

function useActive() {
	const pathname = usePathname();
	return (href: string) =>
		href === "/trades"
			? pathname === "/trades" ||
				(pathname.startsWith("/trades/") && pathname !== "/trades/nouveau")
			: pathname.startsWith(href);
}

/** Où en sont tes règles : la plus urgente, en une ligne. */
function RulesMini() {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const [tz] = useState(browserTimezone);
	const today = useQuery({
		...trpc.rules.today.queryOptions({ tz }),
		refetchInterval: 60_000,
		enabled: isPro,
	});
	if (!isPro || !today.data) return null;
	const items = today.data;
	const order = { stop: 0, warning: 1, ok: 2, info: 3 } as const;
	const top = [...items].sort((a, b) => order[a.level] - order[b.level])[0];
	return (
		<Link
			href="/regles"
			className="border-sidebar-border hover:border-primary/40 block rounded-lg border bg-white/[0.02] p-3 transition"
		>
			<p className="text-sm font-semibold text-white">Règles du jour</p>
			{top ? (
				<p className="mt-1.5 flex items-start gap-2 text-xs leading-snug">
					<span className="mt-px">
						<LevelIcon level={top.level} />
					</span>
					<span className="line-clamp-2">{top.message}</span>
				</p>
			) : (
				<p className="mt-1.5 text-xs leading-snug">
					Pose tes règles : l'app te prévient avant l'erreur.
				</p>
			)}
			{items.length > 0 && (
				<p className="text-sidebar-foreground/70 mt-1.5 text-[11px]">
					{items.length} règle{items.length > 1 ? "s" : ""} active
					{items.length > 1 ? "s" : ""}
				</p>
			)}
		</Link>
	);
}

function SignOut({ className }: { className?: string }) {
	const router = useRouter();
	return (
		<button
			type="button"
			aria-label="Se déconnecter"
			title="Se déconnecter"
			onClick={() =>
				authClient.signOut({
					fetchOptions: { onSuccess: () => router.push("/") },
				})
			}
			className={cn(
				"hover:text-foreground flex size-8 items-center justify-center rounded-md transition hover:bg-white/5",
				className,
			)}
		>
			<LogOut className="size-4" />
		</button>
	);
}

/** Barre latérale de l'espace connecté (écrans larges). */
export function AppSidebar() {
	const isActive = useActive();
	const { isPro } = usePlan();
	const { data: session } = authClient.useSession();
	const name = session?.user.name ?? "";
	const initials = name.slice(0, 2).toUpperCase();

	return (
		<aside className="bg-sidebar border-sidebar-border text-sidebar-foreground sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r px-3.5 py-5 lg:flex">
			<Logo href="/dashboard" className="px-2 text-[15px] text-white" />
			<Link
				href="/trades/nouveau"
				className={cn(buttonPrimary, "h-10 w-full rounded-lg")}
			>
				<Plus className="size-4" />
				Ajouter un trade
			</Link>
			<nav aria-label="Menu principal" className="flex flex-col gap-0.5">
				{NAV.map((item) => (
					<Link
						key={item.href}
						href={item.href}
						aria-current={isActive(item.href) ? "page" : undefined}
						className={cn(
							"flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[15px] font-medium transition",
							isActive(item.href)
								? "bg-sidebar-accent text-white"
								: "hover:text-foreground hover:bg-white/[0.03]",
						)}
					>
						<item.icon className="size-[18px]" aria-hidden="true" />
						{item.label}
						{item.pro && !isPro && <ProBadge className="ml-auto" />}
					</Link>
				))}
			</nav>
			<div className="mt-auto flex flex-col gap-3">
				<RulesMini />
				<div className="flex items-center gap-2.5 px-1.5">
					<span className="bg-sidebar-accent flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white">
						{initials}
					</span>
					<span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
						{name}
					</span>
					<SignOut />
				</div>
			</div>
		</aside>
	);
}

/** Barre du haut et menu défilant (téléphone et tablette). */
export function AppMobileBar() {
	const isActive = useActive();
	const { isPro } = usePlan();
	const pathname = usePathname();
	const nav = useRef<HTMLElement>(null);

	// Le menu défile : on y fait apparaître la page en cours.
	// biome-ignore lint/correctness/useExhaustiveDependencies: à relancer à chaque changement de page.
	useEffect(() => {
		nav.current
			?.querySelector('[aria-current="page"]')
			?.scrollIntoView({ block: "nearest", inline: "center" });
	}, [pathname]);

	return (
		<header className="bg-sidebar/95 border-sidebar-border sticky top-0 z-30 border-b backdrop-blur lg:hidden">
			<div className="flex h-14 items-center gap-3 px-4">
				<Link href="/dashboard" aria-label="Tableau de bord">
					<LogoMark className="size-7" />
				</Link>
				<Link
					href="/trades/nouveau"
					className={cn(buttonPrimary, "ml-auto h-9 rounded-lg px-3")}
				>
					<Plus className="size-4" />
					Nouveau trade
				</Link>
				<SignOut className="text-sidebar-foreground" />
			</div>
			<nav
				ref={nav}
				aria-label="Menu"
				className="flex gap-1 overflow-x-auto px-3 pb-2"
			>
				{NAV.map((item) => (
					<Link
						key={item.href}
						href={item.href}
						aria-current={isActive(item.href) ? "page" : undefined}
						className={cn(
							"rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition",
							isActive(item.href)
								? "bg-sidebar-accent text-white"
								: "text-sidebar-foreground hover:text-foreground",
						)}
					>
						{item.label}
						{item.pro && !isPro && <ProBadge className="ml-1.5 align-middle" />}
					</Link>
				))}
			</nav>
		</header>
	);
}
