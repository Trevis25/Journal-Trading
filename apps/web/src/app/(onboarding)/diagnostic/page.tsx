import { ArrowRight, Lock } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LogoMark } from "@/components/brand/logo";
import {
	LOSS_UPPER,
	label,
	STRUGGLE_SHORT,
	STYLE_SHORT,
} from "@/components/onboarding/questions";
import { TrackedLink, TrackView } from "@/components/tracking";
import { getAppState } from "@/lib/app-state";

export const metadata: Metadata = { title: "Ton diagnostic" };

/** Contenus verrouillés : ce que le diagnostic complet apporte après paiement. */
const LOCKED = [
	{
		title: "Tes 3 déclencheurs émotionnels",
		lines: [
			"Après 2 pertes consécutives sur la même séance",
			"Dans les 15 minutes qui suivent l'ouverture",
			"Quand ton gain journalier dépasse ton objectif",
		],
	},
	{
		title: "Ton moment le plus dangereux de la semaine",
		lines: ["Le vendredi après-midi", "Taille de position moyenne × 1,8"],
	},
	{
		title: "Ton plan anti-revenge en 3 règles",
		lines: [
			"Stop automatique après 2 pertes",
			"Pause obligatoire de 15 minutes",
			"Taille réduite de moitié jusqu'au prochain gain",
		],
	},
];

export default async function DiagnosticPage() {
	const state = await getAppState();
	if (!state) redirect("/login");
	if (state.hasAccess) redirect("/dashboard");
	if (!state.onboardingDone || !state.profile) redirect("/onboarding");

	const p = state.profile;
	const struggles = p.struggles.map((s) => STRUGGLE_SHORT[s] ?? s);
	const mainStruggle = struggles[0] ?? "tes émotions";
	const markets = p.markets.map((m) => label("markets", m)).join(", ");
	const style = (p.style && STYLE_SHORT[p.style]) || "Trader";
	const loss = (p.badMonthLoss && LOSS_UPPER[p.badMonthLoss]) || null;

	return (
		<div className="mx-auto max-w-2xl">
			<TrackView name="diagnostic_view" />
			<p className="text-primary text-center text-sm font-semibold">
				Ton profil de trader est prêt
			</p>
			<h1 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
				Ton piège n°1 : {mainStruggle}.
			</h1>

			<div className="mt-6 flex flex-wrap justify-center gap-2">
				<span className="bg-card border-input rounded-full border px-3 py-1 text-sm font-medium">
					{style}
				</span>
				<span className="bg-card border-input rounded-full border px-3 py-1 text-sm font-medium">
					{markets}
				</span>
			</div>

			{/* Ce qu'on a retenu de ses réponses : personnalisation perçue, sans IA. */}
			<div className="border-input bg-card/90 mt-8 flex gap-3 rounded-2xl border p-5">
				<LogoMark className="size-8" />
				<p className="leading-relaxed">
					{loss ? (
						<>
							Tu nous as dit perdre jusqu'à{" "}
							<span className="font-bold">{loss}</span> sur un mois difficile.{" "}
						</>
					) : null}
					{struggles.length > 1 ? (
						<>
							On a noté <span className="font-bold">{struggles[0]}</span> et{" "}
							<span className="font-bold">{struggles[1]}</span> : ce sont
							précisément les erreurs que ton journal va chiffrer, trade par
							trade.
						</>
					) : (
						<>
							On a noté <span className="font-bold">{mainStruggle}</span> :
							c'est précisément l'erreur que ton journal va chiffrer, trade par
							trade.
						</>
					)}
				</p>
			</div>

			{/* Aperçu flouté de ce que le diagnostic complet apporte (exemples). */}
			<p className="mt-8 text-sm font-semibold">
				Ce que ton journal va analyser pour toi :
			</p>
			<div className="relative mt-3">
				<div aria-hidden="true" className="space-y-3 select-none">
					{LOCKED.map((block) => (
						<div
							key={block.title}
							className="border-border bg-card/90 rounded-2xl border p-5"
						>
							<p className="font-semibold">{block.title}</p>
							<ul className="mt-2 space-y-1 blur-[6px]">
								{block.lines.map((line) => (
									<li key={line} className="text-muted-foreground text-sm">
										{line}
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
				<div className="from-background/0 via-background/60 to-background absolute inset-0 flex items-end justify-center rounded-2xl bg-gradient-to-b pb-6">
					<div className="text-center">
						<span className="bg-primary text-primary-foreground mx-auto flex size-11 items-center justify-center rounded-full shadow-lg">
							<Lock className="size-5" />
						</span>
						<TrackedLink
							event="diagnostic_cta"
							href="/abonnement"
							className="group bg-primary text-primary-foreground hover:bg-primary/90 mt-4 inline-flex h-12 items-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold whitespace-nowrap transition"
						>
							Débloquer mon diagnostic complet
							<ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
						</TrackedLink>
					</div>
				</div>
			</div>
		</div>
	);
}
