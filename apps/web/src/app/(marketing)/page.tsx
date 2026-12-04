import {
	ArrowRight,
	Check,
	Download,
	Flame,
	Languages,
	Plus,
	Repeat,
	ShieldCheck,
	Target,
	Zap,
} from "lucide-react";

import { GoogleButton } from "@/components/auth/google-button";
import { Candles, PageCandles } from "@/components/brand/candles";
import { DemoFilm } from "@/components/landing/demo-film";
import { EmotionCostCard } from "@/components/landing/emotion-cost-card";
import { FloatNotes } from "@/components/landing/float-notes";
import {
	PropFirmVisual,
	StrategyVisual,
	WeekReviewCard,
	WhatIfCard,
} from "@/components/landing/showcases";
import { LandingTracker, SignupLink } from "@/components/tracking";
import { site } from "@/lib/site";

// Engagements vérifiables, pas de chiffres d'audience : on n'en a pas encore.
const TRUST = [
	{ icon: Languages, label: "100\u00a0% en français" },
	{ icon: Target, label: "Pensé pour les prop firms" },
	{ icon: ShieldCheck, label: "Sans cookie publicitaire" },
	{ icon: Download, label: "Tes données exportables à tout moment" },
];

const POINTS = [
	"Score sur 100 à chaque trade : discipline, psychologie, exécution",
	"Résultats par émotion, par jour de la semaine et par heure",
	"Le trade qui t'a coûté le plus, et pourquoi",
];

const ANALYSIS_POINTS = [
	"Les schémas qui se répètent, repérés dans tes propres trades",
	"« Et si… » : ta courbe sans revanche, sans trades hors plan ou sans stop",
	"Ton meilleur créneau horaire, et celui qui te coûte",
];

const REVIEW_POINTS = [
	"Ta note de discipline face à ton score réel",
	"Le piège de la semaine, chiffré en dollars",
	"Un objectif concret pour la semaine suivante, et son suivi",
];

const PROBLEMS = [
	{
		icon: Flame,
		tone: "text-loss bg-loss-fill/15",
		title: "Le trade de revanche",
		text: "Une perte, puis une autre pour «\u00a0te refaire\u00a0». La journée finit pire qu'elle n'a commencé.",
	},
	{
		icon: Zap,
		tone: "text-amber-400 bg-amber-500/15",
		title: "Le FOMO",
		text: "Le mouvement est parti sans toi. Tu cours après le prix, sans stop, avec trop de taille.",
	},
	{
		icon: Repeat,
		tone: "text-primary bg-primary/15",
		title: "L'overtrading",
		text: "Rien ne bouge, tu t'ennuies, et tu prends des trades qui ne sont pas dans ton plan.",
	},
];

const FAQ = [
	{
		q: "Est-ce un conseil en investissement\u00a0?",
		a: "Non. Le journal analyse ton comportement, pas les marchés. Il ne te dit jamais quoi acheter ou vendre.",
	},
	// Les 3 questions suivantes reprennent ce que les traders tapent dans Google.
	{
		q: "C'est quoi un journal de trading\u00a0?",
		a: "Un carnet où tu notes chaque trade : entrée, sortie, taille, et pourquoi tu l'as pris. Ici, tu notes aussi ton émotion avant d'entrer, et le journal calcule ce que chaque émotion, chaque erreur et chaque règle sautée te coûte en dollars.",
	},
	{
		q: "Journal de trading sur Excel ou application\u00a0?",
		a: "Excel suffit pour quelques trades par semaine. Au-delà, la saisie prend du temps et les formules finissent par casser. L'application importe ton relevé MetaTrader, cTrader ou TopstepX, calcule tes statistiques et repère seule les schémas qui se répètent.",
	},
	{
		q: "Comment arrêter le revenge trading\u00a0?",
		a: "D'abord, le voir : en notant ton émotion avant chaque trade, tu sais enfin combien la revanche te coûte. Ensuite, poser des règles qui t'arrêtent à temps, comme un stop après 2 pertes d'affilée ou 15 minutes de pause après une perte, avec une alerte avant le trade de trop.",
	},
	{
		q: "Avec quelles plateformes ça marche\u00a0?",
		a: "Relevés MetaTrader 4 et 5, cTrader, exports TopstepX et fichiers CSV. Tu peux aussi saisir un trade à la main.",
	},
	{
		q: "Je suis en challenge prop firm, ça m'aide\u00a0?",
		a: "Oui. Tu recopies les règles de ta firme (perte max du jour, perte max du compte, objectif de profit, jours minimum) et le journal suit ta marge, avec une alerte à 70\u00a0% de la limite.",
	},
	{
		q: "Dois-je tout remplir à chaque trade\u00a0?",
		a: "Non. Seule ton émotion avant d'entrer est indispensable pour noter le trade. Ce que tu laisses vide ne compte simplement pas dans ton score.",
	},
	{
		q: "Mes données sont-elles privées\u00a0?",
		a: "Oui. Tes trades, tes notes et tes captures ne sont visibles que par toi, sans cookie publicitaire. Tu peux exporter tes trades ou télécharger une sauvegarde complète à tout moment.",
	},
];

const eyebrow = "text-primary text-[13px] font-bold";
const h2 =
	"mt-2.5 text-3xl leading-tight font-extrabold tracking-[-0.03em] text-balance text-white sm:text-4xl";

function Points({ items }: { items: string[] }) {
	return (
		<ul className="mt-5 space-y-2.5 text-[15px]">
			{items.map((p) => (
				<li key={p} className="flex gap-2.5">
					<Check
						className="text-gain mt-0.5 size-5 shrink-0"
						aria-hidden="true"
					/>
					{p}
				</li>
			))}
		</ul>
	);
}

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
					<ul
						className="fade-in text-foreground/80 mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] font-medium"
						style={at(0, 1000)}
					>
						{TRUST.map((t) => (
							<li key={t.label} className="flex items-center gap-1.5">
								<t.icon
									className="text-gain size-4 shrink-0"
									aria-hidden="true"
								/>
								{t.label}
							</li>
						))}
					</ul>
					<p
						className="fade-in text-muted-foreground mt-2.5 text-xs"
						style={at(0, 1100)}
					>
						MetaTrader 4 et 5, cTrader, TopstepX et fichiers CSV · Pas un
						conseil en investissement
					</p>
				</div>

				<div className="rise-in mt-12 sm:mt-14" style={at(0, 950)}>
					<div className="reveal-lift relative mx-auto max-w-5xl">
						<DemoFilm />
						<FloatNotes />
					</div>
				</div>

				<Compatibility />
			</section>

			{/* LE PROBLÈME */}
			<section
				id="probleme"
				className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6"
			>
				<div className="reveal mx-auto max-w-3xl text-center">
					<p className={eyebrow}>Le problème</p>
					<h2 className={h2}>
						Ce n'est pas ta stratégie qui te coûte le plus. C'est ce que tu fais
						après une perte.
					</h2>
				</div>
				<div className="mt-10 grid gap-4 md:grid-cols-3">
					{PROBLEMS.map((p, i) => (
						<div key={p.title} className={featureCard} style={at(i)}>
							<span
								className={`grid size-10 place-items-center rounded-xl ${p.tone}`}
								aria-hidden="true"
							>
								<p.icon className="size-5" />
							</span>
							<div>
								<h3 className="text-[17px] font-bold text-white">{p.title}</h3>
								<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
									{p.text}
								</p>
							</div>
						</div>
					))}
				</div>
				<p className="reveal text-foreground/70 mx-auto mt-8 max-w-2xl text-center leading-relaxed">
					Ces trades-là, tu les oublies vite. Ton journal, lui, les compte : un
					clic par trade suffit pour voir ce qu'ils te coûtent vraiment.
				</p>
			</section>

			{/* COÛT DES ÉMOTIONS */}
			<section
				id="emotions"
				className="relative isolate mx-auto flex max-w-6xl scroll-mt-24 flex-wrap items-center gap-12 px-4 pt-28 sm:px-6"
			>
				<div className="halo top-[30%] left-[72%] -z-10" aria-hidden="true" />
				<div className="reveal min-w-0 flex-[1_1_380px]">
					<p className={eyebrow}>Coût des émotions</p>
					<h2 className={h2}>Vois enfin combien chaque émotion te coûte.</h2>
					<p className="text-foreground/70 mt-4 leading-relaxed">
						Avant chaque trade, tu indiques ton émotion en un clic. Ton journal
						additionne le reste : ce que tes trades en revanche, en FOMO ou par
						ennui ont coûté, et ce que ton résultat aurait été sans eux.
					</p>
					<Points items={POINTS} />
				</div>

				<EmotionCostCard className="reveal min-w-0 flex-[1_1_420px]" />
			</section>

			{/* ANALYSES */}
			<section
				id="analyses"
				className="relative isolate mx-auto grid max-w-6xl scroll-mt-24 items-center gap-12 px-4 pt-28 sm:px-6 lg:grid-cols-2"
			>
				<div className="halo top-[40%] left-[25%] -z-10" aria-hidden="true" />
				<div className="reveal min-w-0">
					<p className={eyebrow}>Analyses</p>
					<h2 className={h2}>Tes mauvaises habitudes, repérées pour toi.</h2>
					<p className="text-foreground/70 mt-4 leading-relaxed">
						Le journal cherche ce qui se répète dans tes trades : l'heure où tu
						perds, ce qui arrive après deux pertes, la taille que tu augmentes
						pour te refaire. Puis il rejoue ta courbe sans ces trades-là.
					</p>
					<Points items={ANALYSIS_POINTS} />
				</div>
				<WhatIfCard className="reveal min-w-0 lg:order-first" />
			</section>

			{/* REVUE DE LA SEMAINE */}
			<section
				id="revue"
				className="relative isolate mx-auto grid max-w-6xl scroll-mt-24 items-center gap-12 px-4 pt-28 sm:px-6 lg:grid-cols-2"
			>
				<div className="halo top-[40%] left-[75%] -z-10" aria-hidden="true" />
				<div className="reveal min-w-0">
					<p className={eyebrow}>Revue de la semaine</p>
					<h2 className={h2}>Chaque semaine, ton bilan en quelques minutes.</h2>
					<p className="text-foreground/70 mt-4 leading-relaxed">
						Note ta discipline d'abord, avant de voir tes chiffres. Puis compare
						: ton ressenti face à tes trades, le piège qui t'a le plus coûté, et
						l'objectif que tu t'étais fixé.
					</p>
					<Points items={REVIEW_POINTS} />
				</div>
				<WeekReviewCard className="reveal min-w-0" />
			</section>

			{/* STRATÉGIES ET PROP FIRM */}
			<section
				id="strategies"
				className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 sm:px-6"
			>
				<div className="reveal max-w-2xl">
					<p className={eyebrow}>Stratégies et prop firm</p>
					<h2 className={h2}>Ton plan, tes règles, ton challenge.</h2>
				</div>
				<div className="mt-8 grid gap-4 md:grid-cols-2">
					<div className={featureCard} style={at(0)}>
						<StrategyVisual className="rounded-[12px]" />
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Tes stratégies, règle par règle
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Note tes setups et leurs règles d'entrée. À chaque trade, tu
								coches celles que tu as suivies, et tu vois ce que te coûte une
								règle sautée.
							</p>
						</div>
					</div>
					<div className={featureCard} style={at(1)}>
						<PropFirmVisual className="rounded-[12px]" />
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Ton challenge prop firm sous contrôle
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Recopie les règles de ta firme : perte max du jour, perte max du
								compte, objectif. Le journal suit ta marge et te prévient à
								70&nbsp;% de la limite.
							</p>
						</div>
					</div>
				</div>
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

					<div className={featureCard} style={at(0)}>
						<div
							className={`${featureVisual} relative h-[92px] overflow-hidden p-0`}
							aria-hidden="true"
						>
							<Candles
								seed={4242}
								count={16}
								width={360}
								height={92}
								gridLines={2}
								opacity={0.95}
							/>
							<span className="bg-gain-fill/20 text-gain absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[11px] font-bold">
								Entrée
							</span>
							<span className="bg-loss-fill/20 text-loss absolute right-2 bottom-2 rounded-md px-1.5 py-0.5 text-[11px] font-bold">
								Sortie
							</span>
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Captures d'écran
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Attache ton graphique d'entrée et de sortie au trade, pour
								revoir ce que tu voyais au moment de cliquer.
							</p>
						</div>
					</div>

					<div className={featureCard} style={at(1)}>
						<div
							className={`${featureVisual} flex flex-col gap-1.5 text-[13px]`}
							aria-hidden="true"
						>
							{[
								{ tag: "Entrée trop tôt", n: 4, pnl: "−520" },
								{ tag: "Pas de stop", n: 2, pnl: "−310" },
							].map((m) => (
								<div
									key={m.tag}
									className="bg-sidebar border-border flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
								>
									<span className="flex items-center gap-2">
										<span className="border-loss-fill/40 text-loss rounded-full border px-2 py-0.5 text-xs font-semibold">
											{m.tag}
										</span>
										<span className="text-muted-foreground">×{m.n}</span>
									</span>
									<span className="text-loss font-mono font-semibold whitespace-nowrap">
										{m.pnl}&nbsp;$
									</span>
								</div>
							))}
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Étiquettes d'erreurs
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Étiquette tes erreurs en un clic et vois le total de ce que
								chacune t'a coûté.
							</p>
						</div>
					</div>

					<div className={featureCard} style={at(2)}>
						<div
							className={`${featureVisual} flex flex-col gap-1.5 text-[13px]`}
							aria-hidden="true"
						>
							{[
								{ file: "trades.csv", hint: "Excel, Sheets" },
								{ file: "sauvegarde.zip", hint: "Captures comprises" },
							].map((f) => (
								<div
									key={f.file}
									className="bg-sidebar border-border flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
								>
									<span className="flex items-center gap-2 font-semibold">
										<Download className="text-primary size-4" />
										{f.file}
									</span>
									<span className="text-muted-foreground text-xs">
										{f.hint}
									</span>
								</div>
							))}
						</div>
						<div>
							<h3 className="text-[17px] font-bold text-white">
								Tes données t'appartiennent
							</h3>
							<p className="text-foreground/70 mt-1.5 text-sm leading-relaxed">
								Exporte tes trades en CSV ou télécharge une sauvegarde complète,
								à tout moment, même si ton abonnement s'arrête.
							</p>
						</div>
					</div>
				</div>
			</section>

			{/* QUESTIONS */}
			<section
				id="faq"
				className="mx-auto max-w-3xl scroll-mt-24 px-4 pt-28 sm:px-6"
			>
				<div className="reveal text-center">
					<p className={eyebrow}>Questions fréquentes</p>
					<h2 className={h2}>Avant de te lancer.</h2>
				</div>
				<div className="mt-8 space-y-3">
					{FAQ.map((f, i) => (
						<details
							key={f.q}
							open={i === 0}
							className="reveal group bg-sidebar border-border open:border-input rounded-2xl border transition-colors"
							style={at(i)}
						>
							<summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-white [&::-webkit-details-marker]:hidden">
								{f.q}
								<Plus
									className="text-primary size-4 shrink-0 transition-transform duration-300 group-open:rotate-45"
									aria-hidden="true"
								/>
							</summary>
							<p className="text-foreground/70 -mt-1 px-5 pb-4 text-[15px] leading-relaxed">
								{f.a}
							</p>
						</details>
					))}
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
