import { ArrowRight, Check } from "lucide-react";

import { GoogleButton } from "@/components/auth/google-button";
import { Candles, PageCandles } from "@/components/brand/candles";
import { DemoFilm } from "@/components/landing/demo-film";
import { EmotionCostCard } from "@/components/landing/emotion-cost-card";
import { LandingTracker, SignupLink } from "@/components/tracking";
import { site } from "@/lib/site";

const POINTS = [
	"Score sur 100 à chaque trade : discipline, psychologie, exécution",
	"Résultats par émotion, par jour de la semaine et par heure",
	"Le trade qui t'a coûté le plus, et pourquoi",
];

const featureCard =
	"reveal bg-sidebar border-border flex flex-col gap-4 rounded-2xl border p-5 transition-colors duration-300 hover:border-input";
const featureVisual = "bg-card border-border rounded-[10px] border p-3.5";
const at = (i: number, delay = 0) =>
	({ "--i": i, "--delay": `${delay}ms` }) as React.CSSProperties;

// Prop firms vérifiées le 2 déc. 2026 : MetaTrader et/ou cTrader proposés hors
// États-Unis ; Topstep via les exports TopstepX (Trades et Orders), testés sur un
// vrai fichier. Revérifier avant chaque mise en ligne (les plateformes changent).
const PLATFORMS = ["MetaTrader 4", "MetaTrader 5", "cTrader", "TopstepX"];
const PROP_FIRMS = ["Topstep", "FTMO", "FundedNext", "The5ers", "FundingPips"];

/** Bandeau « Fonctionne avec tes comptes », sous la démo. */
function Compatibility() {
	const chip =
		"rounded-full border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors";
	return (
		<div className="reveal mx-auto mt-14 max-w-4xl text-center">
			<p className="text-muted-foreground text-xs font-semibold tracking-[0.14em] uppercase">
				Fonctionne avec tes comptes
			</p>
			<ul className="mt-4 flex flex-wrap items-center justify-center gap-2">
				{PLATFORMS.map((p) => (
					<li
						key={p}
						className={`${chip} border-input bg-card/70 text-foreground/85 hover:text-foreground`}
					>
						{p}
					</li>
				))}
				<li
					aria-hidden="true"
					className="bg-input mx-1 hidden h-5 w-px sm:block"
				/>
				{PROP_FIRMS.map((p) => (
					<li
						key={p}
						className={`${chip} border-border text-foreground/60 hover:text-foreground`}
					>
						{p}
					</li>
				))}
				<li
					className={`${chip} text-muted-foreground border-input border-dashed`}
				>
					+ fichier CSV
				</li>
			</ul>
			<p className="text-muted-foreground mt-3 text-xs">
				Comptes de prop firm sur MetaTrader, cTrader ou TopstepX. Marques citées
				à titre indicatif, sans partenariat.
			</p>
		</div>
	);
}

function PrimaryCta({
	location,
	className = "",
}: {
	location: string;
	className?: string;
}) {
	return (
		<SignupLink
			location={location}
			className={`group btn-glow bg-primary inline-flex h-12 items-center justify-center gap-2 rounded-[10px] px-6 text-[15px] font-semibold whitespace-nowrap text-white ${className}`}
		>
			{site.cta}
			<ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
		</SignupLink>
	);
}

export default function LandingPage() {
	const words = site.promise.split(" ");
	return (
		<>
			<PageCandles />
			<LandingTracker />
			{/* HERO + DÉMO, sur fond de bougies */}
			<section className="relative isolate overflow-clip px-4 pt-32 sm:px-6 sm:pt-36">
				<div className="candle-vignette-soft -z-10" aria-hidden="true" />
				<div className="halo top-[44%] -z-10" aria-hidden="true" />

				<div className="mx-auto max-w-4xl text-center">
					<p className="rise-in border-input bg-card/80 text-foreground/75 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold">
						<span className="pulse-dot bg-gain-fill text-gain size-[7px] rounded-full" />
						Le journal de trading centré sur la psychologie
					</p>
					<h1 className="mt-6 text-4xl leading-[1.04] font-extrabold tracking-[-0.035em] text-balance text-white sm:text-5xl lg:text-6xl">
						{words.map((w, i) => (
							<span key={i}>
								<span className="word-in" style={at(i, 120)}>
									{w}
								</span>
								{i < words.length - 1 && " "}
							</span>
						))}
					</h1>
					<p
						className="rise-in text-foreground/70 mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty"
						style={at(0, 650)}
					>
						{site.description}
					</p>
					<div
						className="rise-in mt-8 flex flex-col items-stretch gap-2.5 sm:flex-row sm:justify-center"
						style={at(0, 800)}
					>
						<PrimaryCta location="hero" />
						<GoogleButton
							trackLocation="google"
							className="border-input bg-card/85 hover:bg-accent h-12 rounded-[10px] text-[15px] shadow-none"
						/>
					</div>
					<p
						className="fade-in text-muted-foreground mt-4 text-[13px]"
						style={at(0, 1000)}
					>
						Compatible avec tes comptes MetaTrader, cTrader, TopstepX et prop
						firm · Pas un conseil en investissement
					</p>
				</div>

				<div className="rise-in mt-12 sm:mt-14" style={at(0, 950)}>
					<DemoFilm className="reveal-lift" />
				</div>

				<Compatibility />
			</section>

			{/* COÛT DES ÉMOTIONS */}
			<section
				id="emotions"
				className="relative isolate mx-auto flex max-w-6xl scroll-mt-24 flex-wrap items-center gap-12 px-4 pt-28 sm:px-6"
			>
				<div className="halo top-[30%] left-[72%] -z-10" aria-hidden="true" />
				<div className="reveal min-w-0 flex-[1_1_380px]">
					<p className="text-primary text-[13px] font-bold">
						Coût des émotions
					</p>
					<h2 className="mt-2.5 text-3xl leading-tight font-extrabold tracking-[-0.03em] text-balance text-white sm:text-4xl">
						Vois enfin combien chaque émotion te coûte.
					</h2>
					<p className="text-foreground/70 mt-4 leading-relaxed">
						Avant chaque trade, tu indiques ton émotion en un clic. Ton journal
						additionne le reste : ce que tes trades en revanche, en FOMO ou par
						ennui ont coûté, et ce que ton résultat aurait été sans eux.
					</p>
					<ul className="mt-5 space-y-2.5 text-[15px]">
						{POINTS.map((p) => (
							<li key={p} className="flex gap-2.5">
								<Check
									className="text-gain mt-0.5 size-5 shrink-0"
									aria-hidden="true"
								/>
								{p}
							</li>
						))}
					</ul>
				</div>

				<EmotionCostCard className="reveal min-w-0 flex-[1_1_420px]" />
			</section>

			{/* FONCTIONNALITÉS */}
			<section
				id="fonctionnalites"
				className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6"
			>
				<h2 className="reveal max-w-2xl text-3xl leading-tight font-extrabold tracking-[-0.03em] text-balance text-white sm:text-4xl">
					Tout ce qu'il faut pour trader avec la tête froide.
				</h2>
				<div className="mt-8 grid gap-4 md:grid-cols-3">
					<div className={featureCard} style={at(0)}>
						<div
							className={`${featureVisual} flex flex-wrap gap-1.5`}
							aria-hidden="true"
						>
							{["Calme", "Confiant", "FOMO", "Revanche", "Peur"].map((e) => (
								<span
									key={e}
									className={
										e === "FOMO"
											? "pulse-ring border-primary bg-primary/20 rounded-full border px-2.5 py-1 text-xs font-semibold text-white"
											: "border-input text-foreground/70 rounded-full border px-2.5 py-1 text-xs font-semibold"
									}
								>
									{e}
								</span>
							))}
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Check-in en 15 secondes
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Ton émotion, ton plan, ton stop : quatre clics par trade, et ton
								score se calcule tout seul.
							</p>
						</div>
					</div>

					<div className={featureCard} style={at(1)}>
						<div className={featureVisual} aria-hidden="true">
							<div className="border-loss-fill/40 bg-loss-fill/10 rounded-lg border px-3 py-2.5 text-[13px]">
								<p className="text-loss flex items-center gap-2 font-bold">
									<span className="pulse-dot bg-loss-fill size-1.5 rounded-full" />
									Stop pour aujourd'hui
								</p>
								<p className="text-foreground/75 mt-1">
									2 pertes d'affilée : ta règle dit d'arrêter.
								</p>
							</div>
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Des règles qui t'arrêtent à temps
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Pertes d'affilée, perte maximale du jour, pause après une perte
								: l'app te prévient avant l'erreur, pas après.
							</p>
						</div>
					</div>

					<div
						id="import"
						className={`${featureCard} scroll-mt-24`}
						style={at(2)}
					>
						<div
							className={`${featureVisual} flex flex-col gap-1.5 text-[13px]`}
							aria-hidden="true"
						>
							<div className="bg-sidebar border-border flex justify-between rounded-lg border px-2.5 py-2">
								<span className="font-semibold">ReportHistory.html</span>
								<span className="text-gain font-semibold">48 trades</span>
							</div>
							<div className="bg-sidebar border-border flex justify-between rounded-lg border px-2.5 py-2">
								<span className="font-semibold">Doublons ignorés</span>
								<span className="text-muted-foreground font-mono">3</span>
							</div>
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Import en quelques secondes
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Relevé MetaTrader 4 ou 5, cTrader, export TopstepX ou fichier
								CSV, comptes de prop firm compris. Réimporte quand tu veux, sans
								doublon.
							</p>
						</div>
					</div>
				</div>
			</section>

			{/* APPEL FINAL */}
			<section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
				<div className="reveal-lift bg-sidebar border-input relative isolate overflow-hidden rounded-[20px] border px-6 py-16 text-center sm:px-8">
					<div className="drift absolute inset-0 -z-10" aria-hidden="true">
						<Candles seed={777} count={48} height={300} opacity={0.18} />
					</div>
					<div className="halo top-[20%] -z-10" aria-hidden="true" />
					<h2 className="mx-auto max-w-2xl text-3xl leading-tight font-extrabold tracking-[-0.03em] text-balance text-white sm:text-4xl">
						Ton prochain trade de revanche peut être le dernier.
					</h2>
					<p className="text-foreground/70 mx-auto mt-3.5 max-w-lg leading-relaxed">
						Crée ton compte, réponds à 4 questions, et découvre ce que tes
						émotions te coûtent.
					</p>
					<PrimaryCta location="final" className="mt-7" />
				</div>
			</section>
		</>
	);
}
