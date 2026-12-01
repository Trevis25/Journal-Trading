import Link from "next/link";

import { Logo } from "@/components/brand/logo";

/** En-tête de la landing : un seul chemin, vers l'inscription. */
export function SiteHeader() {
	return (
		<header className="absolute inset-x-0 top-0 z-20">
			<div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
				<Logo className="text-base" />
				<div className="flex items-center gap-2 sm:gap-4">
					<Link
						href="/login?mode=signin"
						className="text-muted-foreground hover:text-foreground hidden text-sm font-medium sm:inline"
					>
						Se connecter
					</Link>
					<Link
						href="/login"
						className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition"
					>
						Commencer
					</Link>
				</div>
			</div>
		</header>
	);
}
