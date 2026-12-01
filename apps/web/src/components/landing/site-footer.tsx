import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { site } from "@/lib/site";

export function SiteFooter() {
	const year = new Date().getFullYear();
	return (
		<footer className="border-border border-t">
			<div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
				<div className="space-y-2">
					<Logo />
					<p className="text-muted-foreground text-xs">
						© {year} {site.name}. Outil d'analyse comportementale : aucun
						conseil en investissement.
					</p>
				</div>
				<nav className="text-muted-foreground flex gap-6 text-sm">
					<Link href="/cgu" className="hover:text-foreground">
						CGU
					</Link>
					<Link href="/confidentialite" className="hover:text-foreground">
						Confidentialité
					</Link>
				</nav>
			</div>
		</footer>
	);
}
