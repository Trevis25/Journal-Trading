import Link from "next/link";

import { site } from "@/lib/site";

export function SiteFooter() {
	const year = new Date().getFullYear();
	return (
		<footer className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-wrap justify-between gap-x-6 gap-y-3 px-4 pt-10 pb-12 text-[13px] sm:px-6">
			<p>
				© {year} {site.name} · Pas un conseil en investissement
			</p>
			<nav aria-label="Informations légales" className="flex gap-5">
				<Link href="/cgu" className="hover:text-foreground transition">
					CGU
				</Link>
				<Link
					href="/confidentialite"
					className="hover:text-foreground transition"
				>
					Confidentialité
				</Link>
				<Link
					href="/mentions-legales"
					className="hover:text-foreground transition"
				>
					Mentions légales
				</Link>
			</nav>
		</footer>
	);
}
