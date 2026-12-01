import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { GoogleButton } from "@/components/auth/google-button";
import {
	AlertVisual,
	CheckinVisual,
	CostVisual,
} from "@/components/landing/benefit-visuals";
import { ProductPreview } from "@/components/landing/product-preview";
import { site } from "@/lib/site";

const BENEFITS = [
	{
		title: "Vois en euros ce que chaque émotion te coûte.",
		text: "Revenge trading, FOMO, peur de perdre : chaque erreur a enfin un prix.",
		visual: <CostVisual />,
	},
	{
		title: "Ton journal t'alerte avant le trade de trop.",
		text: "Tes règles et tes schémas déclenchent une alerte au moment où tu as l'habitude de craquer.",
		visual: <AlertVisual />,
	},
	{
		title: "10 secondes par trade. Rien de plus.",
		text: "Tu notes ton état d'esprit, ton score se calcule tout seul.",
		visual: <CheckinVisual />,
	},
];

const STEPS = [
	"Réponds à 4 questions sur ta façon de trader",
	"Ajoute tes trades et ton ressenti",
	"Découvre ce que tes émotions te coûtent",
];

function PrimaryCta({ className = "" }: { className?: string }) {
	return (
		<Link
			href="/login"
			className={`group bg-primary text-primary-foreground shadow-primary/25 hover:bg-primary/90 inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold whitespace-nowrap shadow-lg transition ${className}`}
		>
			{site.cta}
			<ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
		</Link>
	);
}

export default function LandingPage() {
	return (
		<>
			{/* HERO */}
			<section className="relative isolate overflow-hidden pt-28 pb-16 sm:pt-32 lg:pb-24">
				<div className="hero-aurora -z-10" />
				<div className="hero-grid -z-10" />

				<div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
					<div className="text-center lg:text-left">
						<p className="border-primary/20 bg-background/70 text-primary inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur">
							Journal de trading et psychologie
						</p>
						<h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
							{site.promise}
						</h1>
						<p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg text-pretty lg:mx-0">
							{site.description}
						</p>

						<div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:justify-center lg:justify-start">
							<PrimaryCta />
							<GoogleButton />
						</div>
						<p className="text-muted-foreground mt-4 text-xs">
							Inscription en 30 secondes
						</p>
					</div>

					<ProductPreview />
				</div>
			</section>

			{/* BÉNÉFICES : une phrase + un visuel */}
			<section className="mx-auto max-w-6xl space-y-16 px-4 py-16 sm:px-6 lg:space-y-24 lg:py-24">
				{BENEFITS.map((b, i) => (
					<div
						key={b.title}
						className="grid items-center gap-8 md:grid-cols-2 md:gap-16"
					>
						<div className={i % 2 === 1 ? "md:order-2" : undefined}>
							<h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
								{b.title}
							</h2>
							<p className="text-muted-foreground mt-4 text-lg">{b.text}</p>
						</div>
						<div className="mx-auto w-full max-w-md">{b.visual}</div>
					</div>
				))}
			</section>

			{/* COMMENT ÇA MARCHE */}
			<section className="border-border bg-muted/40 border-y">
				<div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
					<h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
						Ton premier diagnostic en 2 minutes
					</h2>
					<ol className="mt-10 grid gap-4 md:grid-cols-3">
						{STEPS.map((step, i) => (
							<li
								key={step}
								className="border-border bg-background flex items-center gap-4 rounded-2xl border p-5"
							>
								<span className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold">
									{i + 1}
								</span>
								<span className="font-semibold">{step}</span>
							</li>
						))}
					</ol>
				</div>
			</section>

			{/* CTA FINAL */}
			<section className="relative isolate overflow-hidden">
				<div className="hero-aurora -z-10" />
				<div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6 lg:py-28">
					<h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
						Tes émotions te coûtent de l'argent. Découvre combien.
					</h2>
					<div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
						<PrimaryCta />
						<GoogleButton />
					</div>
				</div>
			</section>
		</>
	);
}
