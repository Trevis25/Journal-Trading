"use client";

import type { AppRouter } from "@journal-trading/api/routers/index";
import { EMOTION_BEFORE_INFO } from "@journal-trading/api/score";
import { cn } from "@journal-trading/ui/lib/utils";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import {
	ChevronLeft,
	ChevronRight,
	MoonStar,
	Plus,
	Sunrise,
	TriangleAlert,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { STRUGGLE_SHORT } from "@/components/onboarding/questions";
import {
	dayLabel,
	money,
	parseDay,
	parseDecimal,
	pnlTone,
	toDayKey,
} from "@/lib/format";
import { browserTimezone } from "@/lib/trading";
import { useTRPC } from "@/utils/trpc";

import { ScoreBadge } from "./checkin";
import { WeekObjective } from "./review";
import { RulesToday } from "./rules-today";
import {
	buttonGhost,
	buttonPrimary,
	card,
	Field,
	input,
	PageHeader,
	SideBadge,
} from "./ui";

type DayData = inferRouterOutputs<AppRouter>["journal"]["day"];

const MOOD = ["Très mauvaise", "Mauvaise", "Moyenne", "Bonne", "Excellente"];
const ENERGY = ["À plat", "Fatigué", "Correcte", "Bonne", "Au top"];

/** Un rappel concret pour chaque piège déclaré à l'onboarding. */
const STRUGGLE_TIP: Record<string, string> = {
	revenge:
		"Après une perte, fais une pause de 15 minutes avant le trade suivant.",
	fomo: "Entrée ratée ? Laisse partir le trade : il y en aura d'autres.",
	cut_winners:
		"Laisse travailler ton objectif : ne coupe pas sans une raison écrite dans ton plan.",
	hold_losers: "Ton stop est ta limite : ne le déplace jamais contre toi.",
	overtrading: "Fixe-toi un nombre maximum de trades pour la séance.",
	no_plan: "Écris ton plan ci-dessous avant ton premier trade.",
};

const isDay = (s: string | null): s is string =>
	!!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

const longDay = (day: string) =>
	parseDay(day).toLocaleDateString("fr-FR", {
		weekday: "long",
		day: "numeric",
		month: "long",
		year: "numeric",
	});

const shiftDay = (day: string, n: number) => {
	const d = parseDay(day);
	d.setDate(d.getDate() + n);
	return toDayKey(d);
};

export function Journal() {
	const trpc = useTRPC();
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const [tz] = useState(browserTimezone);
	const today = toDayKey(new Date());
	const param = params.get("jour");
	const day = isDay(param) ? param : today;

	const goTo = (d: string) =>
		router.replace(
			(d === today ? pathname : `${pathname}?jour=${d}`) as Route,
			{
				scroll: false,
			},
		);

	const data = useQuery({
		...trpc.journal.day.queryOptions({ day, tz }),
		placeholderData: keepPreviousData,
	});
	const recent = useQuery(trpc.journal.recent.queryOptions({ limit: 10 }));

	return (
		<div>
			<PageHeader
				title="Journal du jour"
				description="30 secondes avant la séance, une minute après : c'est cette habitude qui change ton trading."
			/>

			<div className="mb-5 flex flex-wrap items-center gap-2">
				<button
					type="button"
					className={cn(buttonGhost, "size-9 px-0")}
					aria-label="Jour précédent"
					onClick={() => goTo(shiftDay(day, -1))}
				>
					<ChevronLeft className="size-4" />
				</button>
				<p className="min-w-48 text-center text-lg font-bold first-letter:uppercase">
					{longDay(day)}
				</p>
				<button
					type="button"
					className={cn(buttonGhost, "size-9 px-0")}
					aria-label="Jour suivant"
					onClick={() => goTo(shiftDay(day, 1))}
				>
					<ChevronRight className="size-4" />
				</button>
				{day !== today && (
					<button
						type="button"
						className={cn(buttonGhost, "h-9")}
						onClick={() => goTo(today)}
					>
						Aujourd'hui
					</button>
				)}
			</div>

			<div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
				{data.data && !data.isPlaceholderData ? (
					<DayForm key={day} day={day} data={data.data} />
				) : (
					<div className="bg-muted/60 h-96 animate-pulse rounded-2xl" />
				)}

				<aside className={cn(card, "p-5")}>
					<h2 className="font-bold">Journées précédentes</h2>
					{recent.data && recent.data.length === 0 && (
						<p className="text-muted-foreground mt-2 text-sm">
							Tes journées enregistrées apparaîtront ici.
						</p>
					)}
					<ul className="mt-3 space-y-1">
						{recent.data?.map((r) => (
							<li key={r.day}>
								<button
									type="button"
									onClick={() => goTo(r.day)}
									className={cn(
										"w-full rounded-xl px-3 py-2 text-left transition",
										r.day === day ? "bg-primary/10" : "hover:bg-muted",
									)}
								>
									<span className="flex justify-between gap-2 text-sm font-semibold">
										{dayLabel(r.day)}
										{r.mood !== null && (
											<span className="text-muted-foreground text-xs font-normal">
												Humeur {r.mood}/5
											</span>
										)}
									</span>
									{r.review && (
										<span className="text-muted-foreground line-clamp-2 text-xs">
											{r.review}
										</span>
									)}
								</button>
							</li>
						))}
					</ul>
				</aside>
			</div>
		</div>
	);
}

function DayForm({ day, data }: { day: string; data: DayData }) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const save = useMutation(trpc.journal.save.mutationOptions());
	const e = data.entry;
	const [plan, setPlan] = useState(e?.premarketPlan ?? "");
	const [review, setReview] = useState(e?.review ?? "");
	const [mood, setMood] = useState<number | null>(e?.mood ?? null);
	const [energy, setEnergy] = useState<number | null>(e?.energy ?? null);
	const [sleep, setSleep] = useState(
		e?.sleepHours === null || e?.sleepHours === undefined
			? ""
			: String(e.sleepHours).replace(".", ","),
	);
	const [sleepError, setSleepError] = useState<string>();

	const trap = data.struggles[0];
	const closed = data.trades.filter((t) => t.pnl !== null);
	const byCurrency = new Map<string, { pnl: number; trades: number }>();
	for (const t of closed) {
		const c = byCurrency.get(t.currency) ?? { pnl: 0, trades: 0 };
		c.pnl += t.pnl ?? 0;
		c.trades++;
		byCurrency.set(t.currency, c);
	}
	const scored = data.trades.filter((t) => t.score !== null);
	const avgScore = scored.length
		? Math.round(scored.reduce((s, t) => s + (t.score ?? 0), 0) / scored.length)
		: null;

	async function submit(ev: React.FormEvent) {
		ev.preventDefault();
		const hours = parseDecimal(sleep);
		if (hours !== null && (Number.isNaN(hours) || hours < 0 || hours > 24)) {
			setSleepError("Entre 0 et 24 heures.");
			return;
		}
		setSleepError(undefined);
		try {
			await save.mutateAsync({
				day,
				premarketPlan: plan.trim() || null,
				review: review.trim() || null,
				mood,
				energy,
				sleepHours: hours,
			});
			toast.success("Journée enregistrée");
			void queryClient.invalidateQueries({
				queryKey: trpc.journal.recent.queryKey(),
			});
			void queryClient.invalidateQueries({
				queryKey: trpc.journal.day.queryKey({ day }),
			});
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Enregistrement impossible.",
			);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-6" noValidate>
			{/* Avant la séance */}
			<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
				<h2 className="flex items-center gap-2 font-bold">
					<Sunrise className="text-primary size-5" />
					Avant la séance
				</h2>
				{trap && (
					<div className="bg-primary/5 border-primary/20 rounded-xl border px-4 py-3">
						<p className="text-sm">
							<span className="font-bold">
								Ton piège n°1&nbsp;: {STRUGGLE_SHORT[trap] ?? trap}.
							</span>{" "}
							{STRUGGLE_TIP[trap]}
						</p>
					</div>
				)}
				<WeekObjective day={day} />
				<div>
					<p className="mb-2 text-sm font-semibold">Tes règles</p>
					<RulesToday variant="plain" />
				</div>
				<Field label="Ton plan du jour" htmlFor="j-plan" optional>
					<textarea
						id="j-plan"
						className={cn(input, "h-auto min-h-24 py-2.5")}
						maxLength={5000}
						placeholder="Niveaux à surveiller, setups autorisés, perte maximale du jour…"
						value={plan}
						onChange={(ev) => setPlan(ev.target.value)}
					/>
				</Field>
				<div className="grid gap-5 sm:grid-cols-2">
					<Field label="Humeur">
						<Scale
							value={mood}
							onChange={setMood}
							labels={MOOD}
							name="Humeur"
						/>
					</Field>
					<Field label="Énergie">
						<Scale
							value={energy}
							onChange={setEnergy}
							labels={ENERGY}
							name="Énergie"
						/>
					</Field>
				</div>
				<Field
					label="Sommeil"
					htmlFor="j-sleep"
					optional
					error={sleepError}
					className="max-w-40"
				>
					<div className="relative">
						<input
							id="j-sleep"
							className={cn(input, "pr-10")}
							inputMode="decimal"
							placeholder="7,5"
							value={sleep}
							aria-invalid={!!sleepError}
							onChange={(ev) => setSleep(ev.target.value)}
						/>
						<span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
							h
						</span>
					</div>
				</Field>
			</section>

			{/* Après la séance */}
			<section className={cn(card, "space-y-5 p-5 sm:p-6")}>
				<h2 className="flex items-center gap-2 font-bold">
					<MoonStar className="text-primary size-5" />
					Après la séance
				</h2>

				{data.trades.length === 0 ? (
					<div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-sm">
						<p>Aucun trade ce jour-là.</p>
						<Link
							href="/trades/nouveau"
							className={cn(buttonGhost, "text-primary")}
						>
							<Plus className="size-4" />
							Ajouter un trade
						</Link>
					</div>
				) : (
					<>
						<p className="text-sm">
							{[...byCurrency.entries()].map(([currency, c], i) => (
								<span key={currency}>
									{i > 0 && " · "}
									{c.trades} trade{c.trades > 1 ? "s" : ""} · résultat net{" "}
									<span className={cn("font-bold", pnlTone(c.pnl))}>
										{money(c.pnl, currency, { signed: true })}
									</span>
								</span>
							))}
							{avgScore !== null && (
								<span>
									{" "}
									· score moyen <ScoreBadge score={avgScore} />
								</span>
							)}
						</p>
						<ul className="space-y-2">
							{data.trades.map((t) => (
								<li key={t.id}>
									<Link
										href={`/trades/${t.id}`}
										className={cn(
											"hover:ring-primary/20 block rounded-xl border px-4 py-3 transition hover:ring-2",
											t.reasons.length
												? "border-loss-fill/30 bg-loss-fill/5"
												: "border-border",
										)}
									>
										<span className="flex flex-wrap items-center gap-2">
											<span className="font-semibold">{t.symbol}</span>
											<SideBadge side={t.side} />
											{t.score !== null && <ScoreBadge score={t.score} />}
											{t.emotionBefore && (
												<span className="text-muted-foreground text-xs">
													{EMOTION_BEFORE_INFO[t.emotionBefore].label}
												</span>
											)}
											<span
												className={cn(
													"ml-auto text-sm font-semibold tabular-nums",
													pnlTone(t.pnl),
												)}
											>
												{t.pnl === null
													? "En cours"
													: money(t.pnl, t.currency, { signed: true })}
											</span>
										</span>
										{t.reasons.length > 0 && t.pnl !== null && (
											<span className="text-loss mt-1.5 flex items-start gap-1.5 text-xs">
												<TriangleAlert className="mt-px size-3.5 shrink-0" />
												<span>
													Ce trade t'a coûté{" "}
													{money(Math.abs(t.pnl), t.currency)}&nbsp;:{" "}
													{t.reasons.join(", ")}.
												</span>
											</span>
										)}
									</Link>
								</li>
							))}
						</ul>
					</>
				)}

				<Field label="Ton bilan en une phrase" htmlFor="j-review" optional>
					<textarea
						id="j-review"
						className={cn(input, "h-auto min-h-20 py-2.5")}
						maxLength={5000}
						placeholder="Ce que tu refais demain, ce que tu arrêtes."
						value={review}
						onChange={(ev) => setReview(ev.target.value)}
					/>
				</Field>
			</section>

			<button type="submit" className={buttonPrimary} disabled={save.isPending}>
				{save.isPending ? "Enregistrement…" : "Enregistrer la journée"}
			</button>
		</form>
	);
}

/** Échelle de 1 à 5 avec le libellé du choix en dessous. */
function Scale({
	value,
	onChange,
	labels,
	name,
}: {
	value: number | null;
	onChange: (value: number | null) => void;
	labels: string[];
	name: string;
}) {
	return (
		<div>
			<fieldset className="flex gap-1.5">
				<legend className="sr-only">{name}</legend>
				{labels.map((label, i) => {
					const n = i + 1;
					return (
						<button
							key={label}
							type="button"
							aria-pressed={value === n}
							aria-label={`${name} : ${label}`}
							title={label}
							onClick={() => onChange(value === n ? null : n)}
							className={cn(
								"h-10 flex-1 rounded-xl border text-sm font-bold transition",
								value === n
									? "border-primary bg-primary/5 text-primary"
									: "border-border hover:bg-muted",
							)}
						>
							{n}
						</button>
					);
				})}
			</fieldset>
			<p className="text-muted-foreground mt-1 h-4 text-xs">
				{value !== null ? labels[value - 1] : "1 = au plus bas, 5 = au top"}
			</p>
		</div>
	);
}
