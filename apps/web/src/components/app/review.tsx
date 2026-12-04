"use client";

import {
	addDays,
	MAX_OBJECTIVE,
	type ObjectiveKept,
	selfImage,
	weekStartOf,
} from "@journal-trading/api/review";
import { cn } from "@journal-trading/ui/lib/utils";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import {
	Activity,
	ArrowRight,
	CalendarCheck,
	Check,
	ChevronLeft,
	ChevronRight,
	ClipboardCheck,
	Flame,
	Minus,
	NotebookPen,
	ShieldCheck,
	Target,
	ThumbsUp,
	TriangleAlert,
	X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
	dayLabel,
	money,
	parseDay,
	percent,
	pnlTone,
	toDayKey,
} from "@/lib/format";
import { usePlan } from "@/lib/plan";
import { browserTimezone, type WeekReviewData } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { scoreTone } from "./checkin";
import { ProLock } from "./pro-lock";
import { ScopeFilters, useScopeAndPeriod } from "./scope-filters";
import {
	buttonGhost,
	buttonPrimary,
	buttonSecondary,
	card,
	EmptyState,
	Field,
	input,
	PageHeader,
} from "./ui";

type Data = WeekReviewData;
type Report = Data["report"];

const isDay = (s: string | null): s is string =>
	!!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** « Semaine du 30 nov. au 6 déc. » */
function weekLabel(start: string, end: string) {
	const a = parseDay(start);
	const b = parseDay(end);
	const from = a.toLocaleDateString("fr-FR", {
		day: "numeric",
		...(a.getMonth() !== b.getMonth() ? { month: "short" } : {}),
	});
	const to = b.toLocaleDateString("fr-FR", {
		day: "numeric",
		month: "short",
		...(b.getFullYear() !== new Date().getFullYear()
			? { year: "numeric" }
			: {}),
	});
	return `Semaine du ${from} au ${to}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Écart signé, avec le vrai signe moins. */
const signed = (n: number, unit = "") =>
	`${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}${unit}`;

const KEPT: { value: ObjectiveKept; label: string }[] = [
	{ value: "yes", label: "Oui" },
	{ value: "partly", label: "En partie" },
	{ value: "no", label: "Non" },
];

/** Page Revue de la semaine : réservée à Pro. */
export function WeeklyReview() {
	const { isPro } = usePlan();
	if (isPro) return <WeekReviewPage />;
	return (
		<div>
			<PageHeader
				title="Revue de la semaine"
				description="5 minutes chaque semaine pour faire le point et te fixer un objectif."
			/>
			<ProLock
				title="Chaque semaine, un piège en moins"
				description="Tu notes ta semaine avant de voir tes chiffres, l'app te montre le piège qui t'a coûté le plus, et tu repars avec un objectif que tu retrouves chaque jour dans ton journal."
				points={[
					"Ta note comparée à ton score réel",
					"Le piège de la semaine, chiffré",
					"Un objectif pour la semaine suivante",
					"Ta série de semaines revues",
				]}
			/>
		</div>
	);
}

function WeekReviewPage() {
	const trpc = useTRPC();
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const filters = useScopeAndPeriod();
	const { accounts, tz, selected } = filters;
	const param = params.get("semaine");
	const requested = isDay(param) ? param : undefined;

	const goTo = (week: string | null) =>
		router.replace((week ? `${pathname}?semaine=${week}` : pathname) as Route, {
			scroll: false,
		});

	const query = useQuery({
		...trpc.review.week.queryOptions({
			scope: selected?.scope ?? { currency: "USD" },
			tz,
			week: requested,
		}),
		enabled: !!selected,
		placeholderData: keepPreviousData,
	});
	const d = query.data;

	const header = (
		<PageHeader
			title="Revue de la semaine"
			description="Chaque fin de semaine, 5 minutes pour regarder ta semaine en face et te fixer un seul objectif."
		/>
	);

	if (accounts.isSuccess && !selected)
		return (
			<div>
				{header}
				<EmptyState
					icon={<CalendarCheck className="size-6" />}
					title="Commence par créer ton compte de trading"
					description="Ta revue s'appuie sur tes trades de la semaine."
					action={
						<Link href="/comptes" className={buttonPrimary}>
							Créer un compte
						</Link>
					}
				/>
			</div>
		);

	return (
		<div>
			{header}
			<div className="mb-5 flex flex-wrap items-center gap-2">
				<ScopeFilters state={filters} withPeriod={false} className="mb-0" />
				{d && (
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							className={cn(buttonGhost, "size-9 px-0")}
							aria-label="Semaine précédente"
							onClick={() => goTo(addDays(d.week.start, -7))}
						>
							<ChevronLeft className="size-4" />
						</button>
						<p className="min-w-52 text-center text-lg font-bold">
							{weekLabel(d.week.start, d.week.end)}
						</p>
						<button
							type="button"
							className={cn(buttonGhost, "size-9 px-0")}
							aria-label="Semaine suivante"
							disabled={d.week.current}
							onClick={() => goTo(addDays(d.week.start, 7))}
						>
							<ChevronRight className="size-4" />
						</button>
						{d.week.current && (
							<span className="bg-primary/10 text-primary rounded-full px-2.5 py-0.5 text-xs font-semibold">
								En cours
							</span>
						)}
						{d.week.start !== d.week.byDefault && (
							<button
								type="button"
								className={cn(buttonGhost, "h-9")}
								onClick={() => goTo(null)}
							>
								{d.week.byDefault === weekStartOf(toDayKey(new Date()))
									? "Cette semaine"
									: "Semaine à revoir"}
							</button>
						)}
					</div>
				)}
			</div>

			<div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
				{d ? (
					<div
						className={cn(
							"min-w-0 transition-opacity",
							query.isPlaceholderData && "pointer-events-none opacity-60",
						)}
					>
						{/* Une clé par semaine : changer de compte garde ce qui est en cours de saisie. */}
						<WeekView key={d.week.start} data={d} tz={tz} />
					</div>
				) : (
					<div className="bg-muted/60 h-96 animate-pulse rounded-2xl" />
				)}

				<aside className="space-y-4">
					<section className={cn(card, "p-5")}>
						<p className="flex items-center gap-2 font-bold">
							<Flame
								className={cn(
									"size-5",
									d?.streak ? "text-primary" : "text-muted-foreground",
								)}
							/>
							{d ? plural(d.streak, "semaine") : "…"} d'affilée
						</p>
						<p className="text-muted-foreground mt-1 text-xs">
							Semaines revues sans interruption. Une semaine sans trade ne casse
							pas la série.
						</p>
					</section>
					<section className={cn(card, "p-5")}>
						<h2 className="font-bold">Tes revues</h2>
						{d && d.history.length === 0 && (
							<p className="text-muted-foreground mt-2 text-sm">
								Tes revues apparaîtront ici, semaine après semaine.
							</p>
						)}
						<ul className="mt-3 space-y-1">
							{d?.history.map((h) => (
								<li key={h.weekStart}>
									<button
										type="button"
										onClick={() => goTo(h.weekStart)}
										className={cn(
											"w-full rounded-xl px-3 py-2 text-left transition",
											h.weekStart === d.week.start
												? "bg-primary/10"
												: "hover:bg-muted",
										)}
									>
										<span className="flex justify-between gap-2 text-sm font-semibold">
											Semaine du {dayLabel(h.weekStart, false)}
											{h.rating !== null && (
												<span className="text-muted-foreground text-xs font-normal">
													{h.rating}/10
												</span>
											)}
										</span>
										{h.objective && (
											<span className="text-muted-foreground mt-0.5 flex items-start gap-1.5 text-xs">
												<KeptIcon kept={h.objectiveKept} />
												<span className="line-clamp-2">{h.objective}</span>
											</span>
										)}
									</button>
								</li>
							))}
						</ul>
					</section>
				</aside>
			</div>
		</div>
	);
}

function KeptIcon({ kept }: { kept: ObjectiveKept | null }) {
	const label =
		kept === "yes"
			? "Objectif tenu"
			: kept === "partly"
				? "Objectif tenu en partie"
				: kept === "no"
					? "Objectif pas tenu"
					: "Objectif non évalué";
	const Icon =
		kept === "yes"
			? Check
			: kept === "no"
				? X
				: kept === "partly"
					? Minus
					: Target;
	return (
		<Icon
			role="img"
			aria-label={label}
			className={cn(
				"mt-px size-3.5 shrink-0",
				kept === "yes" ? "text-gain" : kept === "no" ? "text-loss" : "",
			)}
		/>
	);
}

/** Une semaine : la note à chaud, le bilan, le piège, puis les réponses. */
function WeekView({ data, tz }: { data: Data; tz: string }) {
	const report = data.report;
	const [rating, setRating] = useState<number | null>(
		data.review?.rating ?? null,
	);
	// Première revue d'une semaine tradée : la note avant de voir les chiffres.
	const [revealed, setRevealed] = useState(
		data.review !== null || report.current.trades === 0,
	);

	if (!revealed)
		return (
			<RatingGate
				onPick={(n) => {
					setRating(n);
					setRevealed(true);
				}}
				onSkip={() => setRevealed(true)}
			/>
		);

	return (
		<div className="space-y-4">
			<WeekNumbers data={data} />
			<TrapCard report={report} currency={data.currency} />
			{rating !== null && report.current.trades > 0 && (
				<SelfImageCard rating={rating} summary={report.current} />
			)}
			<ReviewForm data={data} tz={tz} rating={rating} setRating={setRating} />
		</div>
	);
}

function RatingGate({
	onPick,
	onSkip,
}: {
	onPick: (n: number) => void;
	onSkip: () => void;
}) {
	return (
		<section className={cn(card, "px-5 py-8 text-center sm:px-8")}>
			<div className="bg-primary/10 text-primary mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl">
				<Target className="size-6" />
			</div>
			<h2 className="text-lg font-bold">Avant de regarder tes chiffres</h2>
			<p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm">
				Quelle note de discipline te donnes-tu pour cette semaine ? Réponds à
				chaud : on la comparera ensuite à ton score.
			</p>
			<RatingScale
				value={null}
				onChange={(n) => n !== null && onPick(n)}
				className="mx-auto mt-5 max-w-lg"
			/>
			<button
				type="button"
				className={cn(buttonGhost, "mt-4")}
				onClick={onSkip}
			>
				Voir mes chiffres sans me noter
			</button>
		</section>
	);
}

/** Note de 1 à 10. */
function RatingScale({
	value,
	onChange,
	className,
}: {
	value: number | null;
	onChange: (n: number | null) => void;
	className?: string;
}) {
	return (
		<div className={className}>
			<fieldset className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
				<legend className="sr-only">Note de discipline, de 1 à 10</legend>
				{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
					<button
						key={n}
						type="button"
						aria-pressed={value === n}
						aria-label={`${n} sur 10`}
						onClick={() => onChange(value === n ? null : n)}
						className={cn(
							"h-10 rounded-lg border font-mono text-sm font-bold transition",
							value === n
								? "border-primary bg-primary/10 text-primary"
								: "border-border hover:bg-muted",
						)}
					>
						{n}
					</button>
				))}
			</fieldset>
			<p className="text-muted-foreground mt-1.5 flex justify-between text-xs">
				<span>1 = aucune discipline</span>
				<span>10 = irréprochable</span>
			</p>
		</div>
	);
}

function Stat({
	label,
	value,
	tone,
	delta,
}: {
	label: string;
	value: React.ReactNode;
	tone?: string;
	delta?: string | null;
}) {
	return (
		<div className="bg-muted/40 min-w-0 rounded-lg px-3 py-2.5">
			<dt className="text-muted-foreground truncate text-xs font-medium">
				{label}
			</dt>
			<dd
				className={cn(
					"mt-0.5 truncate font-mono text-lg font-semibold tracking-tight",
					tone,
				)}
			>
				{value}
			</dd>
			{delta && (
				<dd className="text-muted-foreground truncate text-xs">{delta}</dd>
			)}
		</div>
	);
}

function WeekNumbers({ data }: { data: Data }) {
	const { current: cur, previous: prev } = data.report;
	const r = data.report;
	const currency = data.currency;
	const compare = prev.trades > 0;
	// Le week-end seulement s'il a été tradé.
	const days = r.days.filter((d, i) => i < 5 || d.trades > 0);
	const today = toDayKey(new Date());
	const dayNote = (d: { day: string; trades: number }) =>
		d.trades
			? plural(d.trades, "trade")
			: d.day > today
				? "à venir"
				: d.day === today
					? "aujourd'hui"
					: "repos";

	return (
		<section className={cn(card, "p-5 sm:p-6")}>
			<h2 className="font-bold">Ta semaine en chiffres</h2>
			{cur.trades === 0 ? (
				<p className="text-muted-foreground mt-2 text-sm">
					Aucun trade clôturé cette semaine
					{data.week.current ? " pour l'instant" : ""}. Tu peux quand même faire
					ta revue et te fixer un objectif.
				</p>
			) : (
				<>
					<dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
						<Stat
							label="Résultat"
							value={money(cur.pnl, currency, { signed: true })}
							tone={pnlTone(cur.pnl)}
							delta={
								compare
									? `${money(cur.pnl - prev.pnl, currency, { signed: true, decimals: 0 })} vs sem. d'avant`
									: null
							}
						/>
						<Stat
							label="Trades"
							value={cur.trades}
							delta={
								compare
									? `${signed(cur.trades - prev.trades)} vs sem. d'avant`
									: null
							}
						/>
						<Stat
							label="Réussite"
							value={cur.winRate === null ? "—" : percent(cur.winRate)}
							delta={
								compare && cur.winRate !== null && prev.winRate !== null
									? `${signed(Math.round((cur.winRate - prev.winRate) * 100), " pts")} vs sem. d'avant`
									: null
							}
						/>
						<Stat
							label="Score moyen"
							value={cur.avgScore === null ? "—" : `${cur.avgScore}/100`}
							tone={scoreTone(cur.avgScore)}
							delta={
								// Un score sur peu de trades se lit avec sa base.
								cur.scored < cur.trades
									? `sur ${plural(cur.scored, "trade")} noté${cur.scored > 1 ? "s" : ""}`
									: compare && cur.avgScore !== null && prev.avgScore !== null
										? `${signed(cur.avgScore - prev.avgScore)} vs sem. d'avant`
										: null
							}
						/>
					</dl>
					{!compare && (
						<p className="text-muted-foreground mt-2 text-xs">
							Pas de trade la semaine d'avant : rien à comparer.
						</p>
					)}

					<ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-1.5">
						{days.map((d) => {
							const best = r.bestDay?.day === d.day;
							const worst = r.worstDay?.day === d.day;
							return (
								<li key={d.day}>
									<Link
										href={`/journal?jour=${d.day}` as Route}
										className={cn(
											"hover:bg-muted block rounded-lg border px-2 py-2 text-center transition",
											best
												? "border-gain/50"
												: worst
													? "border-loss/50"
													: "border-border",
											d.day > today && "opacity-50",
										)}
									>
										<span className="text-muted-foreground block text-xs first-letter:uppercase">
											{parseDay(d.day).toLocaleDateString("fr-FR", {
												weekday: "short",
												day: "numeric",
											})}
										</span>
										<span
											className={cn(
												"block font-mono text-sm font-semibold",
												pnlTone(d.pnl),
											)}
										>
											{d.trades
												? money(d.pnl, currency, {
														signed: true,
														decimals: 0,
														compact: Math.abs(d.pnl) >= 10_000,
													})
												: "—"}
										</span>
										<span className="text-muted-foreground block text-[11px]">
											{dayNote(d)}
										</span>
									</Link>
								</li>
							);
						})}
					</ul>
					{(r.bestDay || r.worstDay) && (
						<p className="text-muted-foreground mt-2 text-xs">
							{r.bestDay &&
								`Meilleur jour : ${dayName(r.bestDay.day)} (${money(r.bestDay.pnl, currency, { signed: true, decimals: 0 })}).`}
							{r.bestDay && r.worstDay && " "}
							{r.worstDay &&
								`Pire jour : ${dayName(r.worstDay.day)} (${money(r.worstDay.pnl, currency, { signed: true, decimals: 0 })}).`}
						</p>
					)}

					<ul className="mt-4 space-y-2.5 text-sm">
						<Fact icon={Activity}>
							{cur.checkins === 0 ? (
								"Aucun check-in rempli : impossible de savoir ce que tes émotions t'ont coûté."
							) : r.riskyEmotions.trades === 0 ? (
								"Aucun trade pris sous le coup d'une émotion à risque."
							) : (
								<>
									Émotions à risque : {plural(r.riskyEmotions.trades, "trade")},{" "}
									<strong className={pnlTone(r.riskyEmotions.pnl)}>
										{money(r.riskyEmotions.pnl, currency, { signed: true })}
									</strong>{" "}
									(
									{r.riskyEmotions.emotions
										.map(
											(e) =>
												`${e.label} ${money(e.pnl, currency, { signed: true, decimals: 0 })}`,
										)
										.join(", ")}
									).
								</>
							)}
						</Fact>
						<Fact icon={ShieldCheck}>
							{r.brokenRules === null ? (
								<>
									Pas encore de règles.{" "}
									<Link href="/regles" className="text-primary font-medium">
										Pose-les
									</Link>{" "}
									pour voir lesquelles tu enfreins.
								</>
							) : r.brokenRules.trades === 0 ? (
								"Aucune règle enfreinte."
							) : (
								<>
									Règles enfreintes sur {plural(r.brokenRules.trades, "trade")}{" "}
									:{" "}
									<strong className={pnlTone(r.brokenRules.pnl)}>
										{money(r.brokenRules.pnl, currency, { signed: true })}
									</strong>
									.
								</>
							)}
						</Fact>
						<Fact icon={ClipboardCheck}>
							Check-in rempli sur {cur.checkins} trade
							{cur.checkins > 1 ? "s" : ""} sur {cur.trades}.
						</Fact>
					</ul>
				</>
			)}
		</section>
	);
}

const dayName = (day: string) =>
	parseDay(day).toLocaleDateString("fr-FR", {
		weekday: "long",
		day: "numeric",
	});

function Fact({
	icon: Icon,
	children,
}: {
	icon: typeof Activity;
	children: React.ReactNode;
}) {
	return (
		<li className="flex items-start gap-2.5">
			<Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
			<span>{children}</span>
		</li>
	);
}

function TrapCard({ report, currency }: { report: Report; currency: string }) {
	const trap = report.trap;
	if (report.current.trades === 0) return null;
	if (!trap)
		return (
			<section className={cn(card, "flex items-start gap-3 p-5 sm:p-6")}>
				<ThumbsUp className="text-gain mt-0.5 size-5 shrink-0" />
				<div>
					<h2 className="font-bold">Pas de piège coûteux cette semaine</h2>
					<p className="text-muted-foreground mt-1 text-sm">
						Aucun de tes trades à risque (émotion, plan, règles) n'a fini en
						perte.
					</p>
				</div>
			</section>
		);
	return (
		<section className={cn(card, "border-loss/30 p-5 sm:p-6")}>
			<h2 className="flex items-center gap-2 font-bold">
				<TriangleAlert className="text-loss size-5" />
				Le piège de ta semaine
			</h2>
			<p className="mt-2">
				{trap.lead}, tu finissais la semaine à{" "}
				<strong className={pnlTone(trap.without)}>
					{money(trap.without, currency, { signed: true })}
				</strong>{" "}
				au lieu de{" "}
				<strong className={pnlTone(report.current.pnl)}>
					{money(report.current.pnl, currency, { signed: true })}
				</strong>
				.
			</p>
			<p className="text-muted-foreground mt-1 text-xs">
				{plural(trap.trades, "trade")} concerné{trap.trades > 1 ? "s" : ""},
				pour {money(trap.pnl, currency, { signed: true })}. Hypothèse : on
				retire seulement ces trades.
			</p>
		</section>
	);
}

function SelfImageCard({
	rating,
	summary,
}: {
	rating: number;
	summary: Report["current"];
}) {
	const { avgScore, scored, trades } = summary;
	const verdict = avgScore === null ? null : selfImage(rating, avgScore);
	return (
		<section className={cn(card, "p-5 sm:p-6")}>
			<h2 className="font-bold">Ta note face à ton score</h2>
			<dl className="mt-3 grid max-w-sm grid-cols-2 gap-3">
				<div>
					<dt className="text-muted-foreground text-xs font-medium">Ta note</dt>
					<dd className="font-mono text-2xl font-bold">
						{rating}
						<span className="text-muted-foreground text-base">/10</span>
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs font-medium">
						Ton score moyen
					</dt>
					<dd
						className={cn("font-mono text-2xl font-bold", scoreTone(avgScore))}
					>
						{avgScore ?? "—"}
						<span className="text-muted-foreground text-base">/100</span>
					</dd>
				</div>
			</dl>
			<p className="mt-3 text-sm font-semibold">
				{verdict?.text ??
					"Pas de score cette semaine : remplis le check-in de tes trades pour comparer."}
			</p>
			{avgScore !== null && scored < trades && (
				<p className="text-muted-foreground mt-1 text-xs">
					Score calculé sur {plural(scored, "trade")} sur {trades} : remplis le
					check-in de chaque trade pour une comparaison fiable.
				</p>
			)}
		</section>
	);
}

function ReviewForm({
	data,
	tz,
	rating,
	setRating,
}: {
	data: Data;
	tz: string;
	rating: number | null;
	setRating: (n: number | null) => void;
}) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const save = useMutation(trpc.review.save.mutationOptions());
	const r = data.review;
	const [kept, setKept] = useState<ObjectiveKept | null>(
		r?.objectiveKept ?? null,
	);
	const [wentWell, setWentWell] = useState(r?.wentWell ?? "");
	const [costMe, setCostMe] = useState(r?.costMe ?? "");
	const [next, setNext] = useState(r?.nextObjective ?? "");

	async function submit(ev: React.FormEvent) {
		ev.preventDefault();
		try {
			await save.mutateAsync({
				week: data.week.start,
				tz,
				rating,
				objectiveKept: kept,
				wentWell: wentWell.trim() || null,
				costMe: costMe.trim() || null,
				nextObjective: next.trim() || null,
			});
			toast.success(r ? "Revue mise à jour" : "Revue enregistrée");
			void queryClient.invalidateQueries({ queryKey: trpc.review.pathKey() });
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Enregistrement impossible.",
			);
		}
	}

	return (
		<form
			onSubmit={submit}
			noValidate
			className={cn(card, "space-y-5 p-5 sm:p-6")}
		>
			<h2 className="flex items-center gap-2 font-bold">
				<NotebookPen className="text-primary size-5" />
				Ta revue
			</h2>

			{data.objective && (
				<div className="bg-primary/5 border-primary/20 rounded-xl border px-4 py-3">
					<p className="text-sm">
						<span className="font-bold">Ton objectif cette semaine :</span>{" "}
						{data.objective}
					</p>
					<fieldset className="mt-2.5 flex flex-wrap items-center gap-1.5">
						<legend className="sr-only">As-tu tenu ton objectif ?</legend>
						<span className="mr-1 text-sm" aria-hidden>
							Tenu ?
						</span>
						{KEPT.map((k) => (
							<button
								key={k.value}
								type="button"
								aria-pressed={kept === k.value}
								onClick={() => setKept(kept === k.value ? null : k.value)}
								className={cn(
									"rounded-lg border px-3 py-1 text-sm font-semibold transition",
									kept === k.value
										? "border-primary bg-primary/10 text-primary"
										: "border-border hover:bg-muted",
								)}
							>
								{k.label}
							</button>
						))}
					</fieldset>
				</div>
			)}

			<Field label="Ta note de discipline">
				<RatingScale value={rating} onChange={setRating} />
			</Field>

			<Field label="Ce qui a marché" htmlFor="r-well" optional>
				<textarea
					id="r-well"
					className={cn(input, "h-auto min-h-20 py-2.5")}
					maxLength={2000}
					placeholder="Un trade, une habitude, une décision dont tu es fier."
					value={wentWell}
					onChange={(ev) => setWentWell(ev.target.value)}
				/>
			</Field>

			<Field label="Ce qui t'a coûté" htmlFor="r-cost" optional>
				<textarea
					id="r-cost"
					className={cn(input, "h-auto min-h-20 py-2.5")}
					maxLength={2000}
					placeholder="Le moment où tu as dérapé, et pourquoi."
					value={costMe}
					onChange={(ev) => setCostMe(ev.target.value)}
				/>
			</Field>

			<Field
				label="Ton objectif pour la semaine prochaine"
				htmlFor="r-next"
				optional
				hint="Un seul, concret et vérifiable. Il s'affichera sur ton tableau de bord et dans ton journal."
			>
				<input
					id="r-next"
					className={input}
					maxLength={MAX_OBJECTIVE}
					placeholder="Ex. : au plus 3 trades par jour"
					value={next}
					onChange={(ev) => setNext(ev.target.value)}
				/>
				{data.ideas.length > 0 && (
					<div className="flex flex-wrap items-center gap-1.5 pt-1">
						<span className="text-muted-foreground text-xs">Idées :</span>
						{data.ideas.map((idea) => (
							<button
								key={idea}
								type="button"
								onClick={() => setNext(idea)}
								className="border-border hover:border-primary/50 hover:text-foreground text-muted-foreground rounded-full border px-3 py-1 text-xs transition"
							>
								{idea}
							</button>
						))}
					</div>
				)}
			</Field>

			<div className="flex flex-wrap items-center gap-3">
				<button
					type="submit"
					className={buttonPrimary}
					disabled={save.isPending}
				>
					{save.isPending
						? "Enregistrement…"
						: r
							? "Mettre à jour ma revue"
							: "Enregistrer ma revue"}
				</button>
				{data.week.current && (
					<p className="text-muted-foreground text-xs">
						La semaine n'est pas finie : tu pourras compléter ta revue jusqu'à
						dimanche.
					</p>
				)}
			</div>
		</form>
	);
}

// ---------------------------------------------------------------------------
// Ailleurs dans l'app

/**
 * Tableau de bord : la revue à faire, sinon l'objectif de la semaine.
 * Rien quand il n'y a ni l'un ni l'autre.
 */
export function WeekReminder({ tz }: { tz: string }) {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const status = useQuery({
		...trpc.review.status.queryOptions({ tz }),
		enabled: isPro,
	});
	const s = status.data;
	if (!isPro || !s) return null;
	if (s.dueWeek)
		return (
			<Link
				href={`/revue?semaine=${s.dueWeek}` as Route}
				className={cn(
					card,
					"border-primary/40 bg-primary/5 hover:border-primary/70 flex flex-wrap items-center gap-3 p-4 transition",
				)}
			>
				<CalendarCheck className="text-primary size-5 shrink-0" />
				<span className="min-w-0 flex-1">
					<span className="block font-semibold">
						Ta revue de la semaine est prête
					</span>
					<span className="text-muted-foreground block text-sm">
						5 minutes pour faire le point et te fixer un objectif.
						{s.streak > 0 &&
							` Ta série : ${plural(s.streak, "semaine")} d'affilée.`}
					</span>
				</span>
				<span className={cn(buttonSecondary, "h-9")}>
					Faire ma revue
					<ArrowRight className="size-4" />
				</span>
			</Link>
		);
	if (s.objective)
		return (
			<div className={cn(card, "flex flex-wrap items-center gap-3 p-4")}>
				<Target className="text-primary size-5 shrink-0" />
				<p className="min-w-0 flex-1 text-sm">
					<span className="font-semibold">Ton objectif de la semaine :</span>{" "}
					{s.objective}
				</p>
				<Link href="/revue" className={cn(buttonGhost, "h-8")}>
					Revue de la semaine
				</Link>
			</div>
		);
	return null;
}

/** Journal du jour : l'objectif de la semaine, pour les jours de cette semaine. */
export function WeekObjective({ day }: { day: string }) {
	const trpc = useTRPC();
	const { isPro } = usePlan();
	const [tz] = useState(browserTimezone);
	const status = useQuery({
		...trpc.review.status.queryOptions({ tz }),
		enabled: isPro,
	});
	const objective = status.data?.objective;
	if (
		!isPro ||
		!objective ||
		weekStartOf(day) !== weekStartOf(toDayKey(new Date()))
	)
		return null;
	return (
		<div className="bg-primary/5 border-primary/20 flex items-start gap-2.5 rounded-xl border px-4 py-3">
			<Target className="text-primary mt-0.5 size-4 shrink-0" />
			<p className="text-sm">
				<span className="font-bold">Ton objectif de la semaine :</span>{" "}
				{objective}
			</p>
		</div>
	);
}
