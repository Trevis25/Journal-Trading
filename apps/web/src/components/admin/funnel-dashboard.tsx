"use client";

import { PAYWALL_REASONS } from "@journal-trading/api/paywall-reasons";
import type { AppRouter } from "@journal-trading/api/routers/index";
import { cn } from "@journal-trading/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useTRPC } from "@/utils/trpc";

import { card, Segmented } from "../app/ui";
import { label, STRUGGLE_SHORT, STYLE_SHORT } from "../onboarding/questions";

type Outputs = inferRouterOutputs<AppRouter>["analytics"];
type Overview = Outputs["overview"];
type Person = Outputs["people"][number];
type Days = 7 | 30 | 90 | 365;

const PERIODS: { value: `${Days}`; label: string }[] = [
	{ value: "7", label: "7 jours" },
	{ value: "30", label: "30 jours" },
	{ value: "90", label: "90 jours" },
	{ value: "365", label: "1 an" },
];

const nf = new Intl.NumberFormat("fr-FR");
const pct = (part: number, whole: number) =>
	whole > 0 ? `${Math.round((part / whole) * 100)} %` : "—";
const dateTime = (iso: string) =>
	new Date(iso).toLocaleString("fr-FR", {
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
const dayLabel = (day: string) =>
	new Date(`${day}T12:00:00`).toLocaleDateString("fr-FR", {
		weekday: "short",
		day: "numeric",
		month: "short",
	});

const STEP_LABEL: Record<Person["furthest"], string> = {
	signup: "Inscrit",
	onboarding: "Questions en cours",
	onboarding_done: "Questions terminées",
	diagnostic: "Diagnostic vu",
	paywall: "Paywall vu",
	checkout: "Offre cliquée",
	paid: "Abonné",
};

const QUESTION_LABEL: Record<string, string> = {
	markets: "Marchés",
	style: "Style",
	struggles: "Pièges",
	badMonthLoss: "Pertes d'un mauvais mois",
};

const CTA_LABEL: Record<string, string> = {
	hero: "Bouton du haut",
	header: "Menu",
	final: "Bas de page",
	google: "Google (landing)",
};

const reasonLabel = (r: string) =>
	PAYWALL_REASONS[r as keyof typeof PAYWALL_REASONS] ?? r;

/** Barre horizontale avec sa valeur écrite : la couleur ne porte jamais seule l'information. */
function Bar({
	label,
	value,
	max,
	note,
	tone = "primary",
}: {
	label: string;
	value: number;
	max: number;
	note?: string;
	tone?: "primary" | "gain" | "loss";
}) {
	return (
		<div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] items-center gap-3 py-1.5 text-sm">
			<span className="truncate" title={label}>
				{label}
			</span>
			<div className="bg-border/60 h-2 overflow-hidden rounded-full">
				<div
					className={cn(
						"grow-x h-full rounded-full",
						tone === "gain"
							? "bg-gain-fill"
							: tone === "loss"
								? "bg-loss-fill"
								: "bg-primary",
					)}
					style={{ width: max > 0 ? `${(value / max) * 100}%` : "0%" }}
				/>
			</div>
			<span className="text-right font-mono text-xs whitespace-nowrap">
				{nf.format(value)}
				{note && <span className="text-muted-foreground"> · {note}</span>}
			</span>
		</div>
	);
}

function Section({
	title,
	hint,
	children,
	className,
}: {
	title: string;
	hint?: string;
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<section className={cn(card, "min-w-0 p-4 sm:p-5", className)}>
			<h2 className="font-semibold">{title}</h2>
			{hint && <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>}
			<div className="mt-3">{children}</div>
		</section>
	);
}

function Empty({ children }: { children: React.ReactNode }) {
	return <p className="text-muted-foreground py-3 text-sm">{children}</p>;
}

export function FunnelDashboard() {
	const trpc = useTRPC();
	const [days, setDays] = useState<Days>(30);
	const [selected, setSelected] = useState<string | null>(null);
	const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const overview = useQuery({
		...trpc.analytics.overview.queryOptions({ days, tz }),
		placeholderData: keepPreviousData,
	});
	const people = useQuery({
		...trpc.analytics.people.queryOptions({ days, tz }),
		placeholderData: keepPreviousData,
	});
	const o = overview.data;

	return (
		<div>
			<div className="mb-5 flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
						Suivi des inscriptions
					</h1>
					<p className="text-muted-foreground mt-0.5 text-sm">
						Où les visiteurs vont, où ils s'arrêtent, et pourquoi ils ne paient
						pas. Tes propres comptes sont exclus.
					</p>
				</div>
				<Segmented
					label="Période"
					value={`${days}`}
					onChange={(v) => setDays(Number(v) as Days)}
					options={PERIODS}
				/>
			</div>

			{!o ? (
				<div className="bg-muted/60 h-80 animate-pulse rounded-xl" />
			) : (
				<div
					className={cn(
						"space-y-3 transition-opacity",
						overview.isPlaceholderData && "opacity-60",
					)}
				>
					<FunnelSection o={o} />
					<div className="grid gap-3 lg:grid-cols-2">
						<DailySection o={o} />
						<SourcesSection o={o} />
					</div>
					<div className="grid gap-3 lg:grid-cols-3">
						<LandingSection o={o} />
						<OnboardingSection o={o} />
						<DevicesSection o={o} />
					</div>
					<PaywallSection o={o} onOpen={setSelected} />
				</div>
			)}

			<PeopleSection
				people={people.data ?? []}
				loading={people.isPending}
				onOpen={setSelected}
			/>

			{selected && (
				<Timeline userId={selected} onClose={() => setSelected(null)} />
			)}
		</div>
	);
}

function FunnelSection({ o }: { o: Overview }) {
	const max = Math.max(...o.funnel.map((s) => s.count), 1);
	const signups = o.funnel.find((s) => s.key === "signups")?.count ?? 0;
	return (
		<Section
			title="Entonnoir"
			hint="Visites et clics : comptés sans suivre personne. À partir de l'inscription : personnes inscrites sur la période, et jusqu'où elles sont allées. Le pourcentage compare chaque étape à la précédente."
		>
			<div className="divide-border/60 divide-y">
				{o.funnel.map((s, i) => {
					const prev = o.funnel[i - 1];
					return (
						<div
							key={s.key}
							className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[14rem_minmax(0,1fr)_9rem]"
						>
							<span className="text-sm font-medium">{s.label}</span>
							<span className="font-mono text-sm font-semibold sm:order-3 sm:text-right">
								{nf.format(s.count)}
							</span>
							<div className="col-span-2 flex items-center gap-3 sm:order-2 sm:col-span-1">
								<div className="bg-border/60 h-2.5 flex-1 overflow-hidden rounded-full">
									<div
										className={cn(
											"grow-x h-full rounded-full",
											s.key === "paid" ? "bg-gain-fill" : "bg-primary",
										)}
										style={
											{
												width: `${(s.count / max) * 100}%`,
												"--i": i,
											} as React.CSSProperties
										}
									/>
								</div>
								<span
									className="text-muted-foreground w-12 text-right font-mono text-xs whitespace-nowrap"
									title="Part de l'étape précédente"
								>
									{prev ? pct(s.count, prev.count) : ""}
								</span>
							</div>
						</div>
					);
				})}
			</div>
			<p className="text-muted-foreground mt-3 text-xs">
				Visite → inscription :{" "}
				<span className="text-foreground font-mono">
					{pct(signups, o.funnel[0]?.count ?? 0)}
				</span>{" "}
				· Inscription → abonné :{" "}
				<span className="text-foreground font-mono">
					{pct(o.funnel.find((s) => s.key === "paid")?.count ?? 0, signups)}
				</span>
			</p>
		</Section>
	);
}

function DailySection({ o }: { o: Overview }) {
	const rows = [...o.daily].reverse().filter((d, i) => i < 14 || d.visits > 0);
	return (
		<Section
			title="Jour par jour"
			hint="Les 14 derniers jours, plus les jours avec des visites."
		>
			<div className="max-h-80 overflow-auto">
				<table className="w-full border-collapse text-sm">
					<thead className="bg-card sticky top-0">
						<tr className="text-muted-foreground border-border border-b text-left text-xs">
							<th scope="col" className="py-2 pr-2 font-medium">
								Jour
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Visites
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Clics
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Inscrits
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Paywall
							</th>
							<th scope="col" className="py-2 text-right font-medium">
								Abonnés
							</th>
						</tr>
					</thead>
					<tbody className="font-mono text-xs">
						{rows.map((d) => (
							<tr
								key={d.day}
								className="border-border/60 border-b last:border-0"
							>
								<td className="text-muted-foreground py-1.5 pr-2 font-sans">
									{dayLabel(d.day)}
								</td>
								<td className="py-1.5 pr-2 text-right">{d.visits}</td>
								<td className="py-1.5 pr-2 text-right">{d.cta}</td>
								<td className="py-1.5 pr-2 text-right">{d.signups}</td>
								<td className="py-1.5 pr-2 text-right">{d.paywall}</td>
								<td
									className={cn(
										"py-1.5 text-right",
										d.paid > 0 && "text-gain font-semibold",
									)}
								>
									{d.paid}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</Section>
	);
}

function SourcesSection({ o }: { o: Overview }) {
	return (
		<Section
			title="Provenance"
			hint="D'où viennent les visiteurs, et lesquels s'inscrivent et paient."
		>
			{o.sources.length === 0 ? (
				<Empty>Pas encore de visite sur cette période.</Empty>
			) : (
				<table className="w-full border-collapse text-sm">
					<thead>
						<tr className="text-muted-foreground border-border border-b text-left text-xs">
							<th scope="col" className="py-2 pr-2 font-medium">
								Source
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Visites
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Inscrits
							</th>
							<th scope="col" className="py-2 pr-2 text-right font-medium">
								Taux
							</th>
							<th scope="col" className="py-2 text-right font-medium">
								Abonnés
							</th>
						</tr>
					</thead>
					<tbody>
						{o.sources.map((s) => (
							<tr
								key={s.source}
								className="border-border/60 border-b last:border-0"
							>
								<td className="py-1.5 pr-2 font-medium capitalize">
									{s.source}
								</td>
								<td className="py-1.5 pr-2 text-right font-mono text-xs">
									{s.visits}
								</td>
								<td className="py-1.5 pr-2 text-right font-mono text-xs">
									{s.signups}
								</td>
								<td className="text-muted-foreground py-1.5 pr-2 text-right font-mono text-xs">
									{pct(s.signups, s.visits)}
								</td>
								<td className="py-1.5 text-right font-mono text-xs">
									{s.paid}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</Section>
	);
}

function LandingSection({ o }: { o: Overview }) {
	const visits = o.funnel[0]?.count ?? 0;
	const scroll = new Map(o.landing.scroll.map((x) => [x.value, x.count]));
	const chapters = new Map(o.landing.chapters.map((x) => [x.value, x.count]));
	const ctaMax = Math.max(...o.landing.cta.map((c) => c.count), 1);
	return (
		<Section
			title="Landing"
			hint="Jusqu'où on lit, ce qu'on regarde de la démo, où on clique."
		>
			<p className="text-muted-foreground text-xs font-medium">
				Lecture de la page
			</p>
			{[25, 50, 75, 100].map((d) => (
				<Bar
					key={d}
					label={`${d} % lus`}
					value={scroll.get(String(d)) ?? 0}
					max={visits}
					note={pct(scroll.get(String(d)) ?? 0, visits)}
				/>
			))}
			<p className="text-muted-foreground mt-3 text-xs font-medium">
				Démo animée
			</p>
			{[1, 2, 3].map((c) => (
				<Bar
					key={c}
					label={`Chapitre ${c}`}
					value={chapters.get(String(c)) ?? 0}
					max={visits}
					note={pct(chapters.get(String(c)) ?? 0, visits)}
				/>
			))}
			<p className="text-muted-foreground mt-3 text-xs font-medium">
				Clics « Créer mon compte »
			</p>
			{o.landing.cta.length === 0 ? (
				<Empty>Aucun clic pour l'instant.</Empty>
			) : (
				o.landing.cta.map((c) => (
					<Bar
						key={c.value}
						label={CTA_LABEL[c.value] ?? c.value}
						value={c.count}
						max={ctaMax}
					/>
				))
			)}
		</Section>
	);
}

function OnboardingSection({ o }: { o: Overview }) {
	const signups = o.funnel.find((s) => s.key === "signups")?.count ?? 0;
	const done = o.funnel.find((s) => s.key === "onboarding")?.count ?? 0;
	const keys = ["markets", "style", "struggles", "badMonthLoss"];
	return (
		<Section
			title="Questions d'onboarding"
			hint="Parmi les inscrits de la période : combien voient chaque question."
		>
			{o.onboarding.map((s) => (
				<Bar
					key={s.step}
					label={`${s.step}. ${QUESTION_LABEL[keys[s.step - 1] ?? ""] ?? ""}`}
					value={s.people}
					max={signups}
					note={pct(s.people, signups)}
				/>
			))}
			<Bar
				label="Terminé"
				value={done}
				max={signups}
				note={pct(done, signups)}
				tone="gain"
			/>
		</Section>
	);
}

function DevicesSection({ o }: { o: Overview }) {
	const visits = o.devices.reduce((s, d) => s + d.visits, 0);
	const signups = o.devices.reduce((s, d) => s + d.signups, 0);
	return (
		<Section
			title="Appareils"
			hint="Téléphone ou ordinateur, et qui s'inscrit le plus."
		>
			{o.devices.map((d) => (
				<Bar
					key={d.device}
					label={
						d.device === "mobile"
							? "Téléphone : visites"
							: "Ordinateur : visites"
					}
					value={d.visits}
					max={visits}
					note={pct(d.visits, visits)}
				/>
			))}
			{o.devices.map((d) => (
				<Bar
					key={`${d.device}-s`}
					label={
						d.device === "mobile"
							? "Téléphone : inscrits"
							: "Ordinateur : inscrits"
					}
					value={d.signups}
					max={signups}
					note={pct(d.signups, signups)}
				/>
			))}
		</Section>
	);
}

function PaywallSection({
	o,
	onOpen,
}: {
	o: Overview;
	onOpen: (userId: string) => void;
}) {
	const p = o.paywall;
	const reasonsTotal = p.reasons.reduce((s, r) => s + r.count, 0);
	const planMax = Math.max(...p.plans.map((x) => x.count), 1);
	const intervals = new Map(p.intervals.map((x) => [x.value, x.count]));
	const tiles = [
		{ label: "Vues du paywall", value: nf.format(p.views) },
		{ label: "Personnes", value: nf.format(p.people) },
		{
			label: "Temps moyen avant de partir",
			value:
				p.avgSeconds == null
					? "—"
					: `${Math.floor(p.avgSeconds / 60)} min ${p.avgSeconds % 60} s`,
		},
		{ label: "Pages de paiement ouvertes", value: nf.format(p.checkouts) },
	];
	return (
		<Section
			title="Paywall"
			hint="Ce que font les gens sur la page d'abonnement, et ce qui les retient."
		>
			<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
				{tiles.map((t) => (
					<div
						key={t.label}
						className="border-border bg-background/40 rounded-lg border px-3 py-2.5"
					>
						<p className="text-muted-foreground truncate text-xs">{t.label}</p>
						<p className="mt-1 font-mono text-lg font-semibold">{t.value}</p>
					</div>
				))}
			</div>
			<div className="mt-4 grid gap-5 lg:grid-cols-3">
				<div>
					<p className="text-muted-foreground text-xs font-medium">
						Qu'est-ce qui te retient ?
					</p>
					{p.reasons.length === 0 ? (
						<Empty>Pas encore de réponse.</Empty>
					) : (
						p.reasons.map((r) => (
							<Bar
								key={r.value}
								label={reasonLabel(r.value)}
								value={r.count}
								max={reasonsTotal}
								note={pct(r.count, reasonsTotal)}
								tone="loss"
							/>
						))
					)}
				</div>
				<div>
					<p className="text-muted-foreground text-xs font-medium">
						Offres cliquées
					</p>
					{p.plans.length === 0 ? (
						<Empty>Aucun clic sur une offre.</Empty>
					) : (
						p.plans.map((x) => (
							<Bar
								key={`${x.offer}-${x.interval}`}
								label={`${x.offer} · ${x.interval === "year" ? "annuel" : "mensuel"}`}
								value={x.count}
								max={planMax}
							/>
						))
					)}
					<p className="text-muted-foreground mt-3 text-xs">
						Passages en mensuel :{" "}
						<span className="text-foreground font-mono">
							{intervals.get("month") ?? 0}
						</span>{" "}
						· en annuel :{" "}
						<span className="text-foreground font-mono">
							{intervals.get("year") ?? 0}
						</span>
					</p>
				</div>
				<div>
					<p className="text-muted-foreground text-xs font-medium">
						Leurs mots
					</p>
					{p.comments.length === 0 ? (
						<Empty>Pas encore de commentaire.</Empty>
					) : (
						<ul className="mt-1 max-h-56 space-y-2 overflow-auto">
							{p.comments.map((c) => (
								<li
									key={`${c.at}-${c.userId}`}
									className="border-border bg-background/40 rounded-lg border px-3 py-2 text-sm"
								>
									<p>« {c.comment} »</p>
									<p className="text-muted-foreground mt-1 text-xs">
										{reasonLabel(c.reason)} · {dateTime(c.at)}
										{c.userId && (
											<>
												{" · "}
												<button
													type="button"
													className="text-primary hover:underline"
													onClick={() => c.userId && onOpen(c.userId)}
												>
													{c.userName || "voir le parcours"}
												</button>
											</>
										)}
									</p>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</Section>
	);
}

function PeopleSection({
	people,
	loading,
	onOpen,
}: {
	people: Person[];
	loading: boolean;
	onOpen: (userId: string) => void;
}) {
	return (
		<Section
			className="mt-3"
			title="Inscrits"
			hint="Chaque personne inscrite sur la période, l'étape la plus loin atteinte et ce qui la retient. Clique pour voir tout son parcours."
		>
			{loading ? (
				<div className="bg-muted/60 h-24 animate-pulse rounded-lg" />
			) : people.length === 0 ? (
				<Empty>Pas encore d'inscrit sur cette période.</Empty>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full min-w-[720px] border-collapse text-sm">
						<thead>
							<tr className="text-muted-foreground border-border border-b text-left text-xs">
								<th scope="col" className="py-2 pr-3 font-medium">
									Inscription
								</th>
								<th scope="col" className="py-2 pr-3 font-medium">
									Personne
								</th>
								<th scope="col" className="py-2 pr-3 font-medium">
									Provenance
								</th>
								<th scope="col" className="py-2 pr-3 font-medium">
									Piège n°1
								</th>
								<th scope="col" className="py-2 pr-3 font-medium">
									Étape atteinte
								</th>
								<th scope="col" className="py-2 pr-3 font-medium">
									Ce qui le retient
								</th>
								<th scope="col" className="py-2 font-medium">
									<span className="sr-only">Parcours</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{people.map((p) => (
								<tr
									key={p.userId}
									className="border-border/60 hover:bg-accent/40 border-b last:border-0"
								>
									<td className="text-muted-foreground py-2 pr-3 font-mono text-xs whitespace-nowrap">
										{dateTime(p.signedUpAt)}
									</td>
									<td className="py-2 pr-3">
										<p className="font-medium">{p.name || "—"}</p>
										<p className="text-muted-foreground text-xs">{p.email}</p>
									</td>
									<td className="py-2 pr-3 text-xs">
										<span className="capitalize">{p.source ?? "direct"}</span>
										<span className="text-muted-foreground">
											{" "}
											· {p.method === "google" ? "Google" : "e-mail"} ·{" "}
											{p.device === "mobile" ? "téléphone" : "ordinateur"}
										</span>
									</td>
									<td className="py-2 pr-3 text-xs">
										{p.struggles[0]
											? (STRUGGLE_SHORT[p.struggles[0]] ?? p.struggles[0])
											: "—"}
									</td>
									<td className="py-2 pr-3">
										<span
											className={cn(
												"inline-flex rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
												p.furthest === "paid"
													? "bg-gain-fill/15 text-gain"
													: p.furthest === "checkout" ||
															p.furthest === "paywall"
														? "bg-primary/15 text-primary"
														: "bg-muted text-foreground/80",
											)}
										>
											{STEP_LABEL[p.furthest]}
											{p.furthest === "onboarding" && p.onboardingStep
												? ` (${p.onboardingStep}/4)`
												: ""}
										</span>
									</td>
									<td className="py-2 pr-3 text-xs">
										{p.reason ? reasonLabel(p.reason) : "—"}
									</td>
									<td className="py-2 text-right">
										<button
											type="button"
											onClick={() => onOpen(p.userId)}
											className="text-primary inline-flex items-center gap-1 text-xs font-semibold hover:underline"
										>
											Parcours
											<ChevronRight className="size-3.5" />
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</Section>
	);
}

/** Phrase lisible pour chaque événement du parcours. */
function describe(e: {
	name: string;
	source: string | null;
	props: Record<string, string | number | boolean>;
}) {
	const p = e.props;
	switch (e.name) {
		case "signup":
			return `Inscription (${p.method === "google" ? "Google" : "e-mail"})`;
		case "signup_source":
			return `Provenance : ${e.source ?? "direct"}`;
		case "onboarding_step":
			return `Question ${p.step} : ${QUESTION_LABEL[String(p.key)] ?? p.key}`;
		case "onboarding_done":
			return "Questions terminées";
		case "diagnostic_view":
			return "Voit son diagnostic";
		case "diagnostic_cta":
			return "Clique sur « Débloquer mon diagnostic complet »";
		case "paywall_view":
			return "Arrive sur le paywall";
		case "paywall_interval":
			return `Passe en ${p.interval === "year" ? "annuel" : "mensuel"}`;
		case "paywall_plan_click":
			return `Clique sur l'offre ${p.offer} (${p.interval === "year" ? "annuel" : "mensuel"})`;
		case "checkout_started":
			return "Ouvre la page de paiement Whop";
		case "paywall_reason":
			return `Ce qui le retient : ${reasonLabel(String(p.reason))}${p.comment ? ` · « ${p.comment} »` : ""}`;
		case "paywall_leave": {
			const s = Number(p.seconds ?? 0);
			return `Quitte le paywall après ${s >= 60 ? `${Math.floor(s / 60)} min ` : ""}${s % 60} s${p.chose ? " (après avoir choisi une offre)" : ""}`;
		}
		case "subscription_active":
			return p.dev ? "Accès de test activé (développement)" : "S'abonne";
		case "first_trade":
			return `Premier trade ${p.via === "import" ? "importé" : "saisi"}`;
		case "landing_view":
			return "Visite la landing";
		case "login_view":
			return "Ouvre la page de connexion";
		default:
			return e.name;
	}
}

function Timeline({
	userId,
	onClose,
}: {
	userId: string;
	onClose: () => void;
}) {
	const trpc = useTRPC();
	const timeline = useQuery(trpc.analytics.timeline.queryOptions({ userId }));
	const t = timeline.data;
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [onClose]);
	return (
		<div className="fade-in fixed inset-0 z-50 flex justify-end">
			<button
				type="button"
				tabIndex={-1}
				aria-label="Fermer le parcours"
				onClick={onClose}
				className="absolute inset-0 bg-black/50"
			/>
			<aside
				role="dialog"
				aria-modal="true"
				aria-label="Parcours de l'inscrit"
				className="bg-card border-border relative h-full w-full max-w-md overflow-y-auto border-l p-5 shadow-2xl"
			>
				<div className="flex items-start justify-between gap-3">
					<div>
						<h2 className="text-lg font-semibold">
							{t?.user.name || "Parcours"}
						</h2>
						<p className="text-muted-foreground text-sm">{t?.user.email}</p>
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Fermer"
						// biome-ignore lint/a11y/noAutofocus: le panneau s'ouvre sur son bouton de fermeture.
						autoFocus
						className="text-muted-foreground hover:text-foreground hover:bg-accent flex size-8 items-center justify-center rounded-lg transition"
					>
						<X className="size-4" />
					</button>
				</div>
				{!t ? (
					<div className="bg-muted/60 mt-5 h-40 animate-pulse rounded-lg" />
				) : (
					<>
						{(t.user.style || t.user.struggles.length > 0) && (
							<p className="border-border bg-background/40 mt-4 rounded-lg border px-3 py-2 text-xs">
								<span className="text-muted-foreground">Profil : </span>
								{[
									t.user.style && (STYLE_SHORT[t.user.style] ?? t.user.style),
									t.user.markets.map((m) => label("markets", m)).join(", "),
									t.user.struggles
										.map((s) => STRUGGLE_SHORT[s] ?? s)
										.join(", "),
								]
									.filter(Boolean)
									.join(" · ")}
							</p>
						)}
						<ol className="border-border mt-5 space-y-3 border-l pl-4">
							{t.events.map((e, i) => (
								<li key={`${e.at}-${i}`} className="relative">
									<span
										className={cn(
											"absolute top-1.5 -left-[21px] size-2.5 rounded-full",
											e.name === "subscription_active" && !e.props.dev
												? "bg-gain-fill"
												: e.name === "paywall_reason" ||
														e.name === "paywall_leave"
													? "bg-loss-fill"
													: "bg-primary",
										)}
									/>
									<p className="text-sm">{describe(e)}</p>
									<p className="text-muted-foreground font-mono text-[11px]">
										{dateTime(e.at)}
										{e.device
											? ` · ${e.device === "mobile" ? "téléphone" : "ordinateur"}`
											: ""}
									</p>
								</li>
							))}
						</ol>
					</>
				)}
			</aside>
		</div>
	);
}
