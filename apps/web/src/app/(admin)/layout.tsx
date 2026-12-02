import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { getIsAdmin } from "@/lib/app-state";

export const metadata: Metadata = { robots: { index: false } };

/** Espace réservé aux comptes de ADMIN_EMAILS ; les autres comptes voient « Accès réservé ». */
export default async function AdminLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const isAdmin = await getIsAdmin();
	if (isAdmin === null) redirect("/login?mode=signin");
	if (!isAdmin)
		return (
			<div className="flex min-h-svh items-center justify-center px-4">
				<div className="border-input bg-card max-w-md rounded-2xl border p-6 text-center">
					<h1 className="text-lg font-semibold">Accès réservé</h1>
					<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
						Le compte avec lequel tu es connecté n'a pas accès au suivi. Ajoute
						son adresse e-mail dans ADMIN_EMAILS (fichier apps/server/.env), ou
						connecte-toi avec un compte qui y figure déjà.
					</p>
					<Link
						href="/"
						className="text-primary mt-4 inline-block text-sm font-semibold hover:underline"
					>
						Retour à l'accueil
					</Link>
				</div>
			</div>
		);
	return (
		<div className="min-h-svh">
			<header className="border-border bg-sidebar/80 sticky top-0 z-30 border-b backdrop-blur">
				<div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
					<Logo href="/" className="text-[15px] text-white [&_svg]:size-7" />
					<span className="text-muted-foreground text-sm">· Suivi</span>
				</div>
			</header>
			<main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
				{children}
			</main>
		</div>
	);
}
