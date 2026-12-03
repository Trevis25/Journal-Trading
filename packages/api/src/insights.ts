/**
 * Analyses sans IA, calculées sur les trades clôturés du trader :
 * - « Et si… » : son résultat sans les trades d'un piège (FOMO, hors plan,
 *   règle enfreinte…), ou en s'arrêtant plus tôt dans la journée ;
 * - schémas : ce qui ressort nettement de son historique (« après 2 pertes
 *   d'affilée… »). Muets quand les données sont trop minces.
 * Module pur : la page l'importe aussi pour recalculer « Et si… » à chaque clic.
 */
import { EMOTION_BEFORE_INFO, type EmotionBefore } from "./score";

export type InsightTrade = {
	id: string;
	/** Jour du trade (AAAA-MM-JJ), dans le fuseau du trader. */
	day: string;
	/** Ouverture et clôture, en millisecondes. */
	openedAt: number;
	closedAt: number | null;
	/** Heure locale d'ouverture (0 à 23). */
	hour: number;
	/** 1 = lundi … 7 = dimanche. */
	weekday: number;
	pnl: number;
	quantity: number | null;
	symbol: string;
	emotionBefore: EmotionBefore | null;
	followedPlan: boolean | null;
	stopPlaced: boolean | null;
	sizeRespected: boolean | null;
	mistakes: string[];
	/** Stratégie choisie, avec au moins une de ses règles non cochée. */
	skippedSetupRule: boolean;
	/** Enfreint une des règles actives du trader (page Règles). */
	brokeRule: boolean;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Dans l'ordre où les trades ont été pris. */
const chronological = (trades: InsightTrade[]) =>
	[...trades].sort(
		(a, b) => a.openedAt - b.openedAt || (a.closedAt ?? 0) - (b.closedAt ?? 0),
	);

function byDay(sorted: InsightTrade[]) {
	const days = new Map<string, InsightTrade[]>();
	for (const t of sorted) {
		const list = days.get(t.day) ?? [];
		list.push(t);
		days.set(t.day, list);
	}
	return days;
}

// ---------------------------------------------------------------------------
// « Et si… »

export type ScenarioGroup = "emotion" | "discipline" | "mistake" | "limit";

export type Scenario = {
	id: string;
	group: ScenarioGroup;
	label: string;
	/** Trades retirés par ce scénario, et leur résultat cumulé. */
	trades: number;
	pnl: number;
	/** Limites de la journée : variantes d'une même ligne (« après 1, 2 ou 3 pertes »). */
	variant?: { key: "losses" | "trades"; value: number };
};

export type WhatIfTrade = { day: string; pnl: number; flags: string[] };

const LOSS_LIMITS = [1, 2, 3];
const TRADE_LIMITS = [2, 3, 5];
const MAX_MISTAKE_SCENARIOS = 5;

/** Scénarios possibles sur ces trades, et pour chaque trade ceux qui le retirent. */
export function buildWhatIf(trades: InsightTrade[]) {
	const sorted = chronological(trades);
	const flags = new Map<string, string[]>(sorted.map((t) => [t.id, []]));
	const meta = new Map<string, Omit<Scenario, "trades" | "pnl">>();
	const flag = (
		t: InsightTrade,
		id: string,
		info: Omit<Scenario, "trades" | "pnl" | "id">,
	) => {
		flags.get(t.id)?.push(id);
		if (!meta.has(id)) meta.set(id, { id, ...info });
	};

	const mistakeCount = new Map<string, number>();
	for (const t of sorted)
		for (const m of t.mistakes)
			mistakeCount.set(m, (mistakeCount.get(m) ?? 0) + 1);
	const topMistakes = new Set(
		[...mistakeCount.entries()]
			.sort((a, b) => b[1] - a[1])
			.slice(0, MAX_MISTAKE_SCENARIOS)
			.map(([name]) => name),
	);

	for (const t of sorted) {
		const emotion = t.emotionBefore
			? EMOTION_BEFORE_INFO[t.emotionBefore]
			: null;
		if (t.emotionBefore && emotion?.risky)
			flag(t, `emotion:${t.emotionBefore}`, {
				group: "emotion",
				label: `Sans tes trades ${emotion.reason ?? emotion.label}`,
			});
		if (t.followedPlan === false)
			flag(t, "plan", {
				group: "discipline",
				label: "Sans les trades hors de ton plan",
			});
		if (t.stopPlaced === false)
			flag(t, "stop", {
				group: "discipline",
				label: "Sans les trades sans stop",
			});
		if (t.sizeRespected === false)
			flag(t, "size", {
				group: "discipline",
				label: "Sans les trades à la taille non respectée",
			});
		if (t.skippedSetupRule)
			flag(t, "setup", {
				group: "discipline",
				label: "Sans les trades où tu as sauté une règle de ta stratégie",
			});
		if (t.brokeRule)
			flag(t, "rules", {
				group: "discipline",
				label: "Sans les trades qui enfreignent tes règles",
			});
		for (const m of t.mistakes)
			if (topMistakes.has(m))
				flag(t, `mistake:${m}`, {
					group: "mistake",
					label: `Sans les trades « ${m} »`,
				});
	}

	// Limites de la journée, dans l'ordre où les trades ont été pris.
	for (const day of byDay(sorted).values()) {
		for (const n of LOSS_LIMITS) {
			let streak = 0;
			let stopped = false;
			for (const t of day) {
				if (stopped)
					flag(t, `losses:${n}`, {
						group: "limit",
						label: `En t'arrêtant après ${n === 1 ? "une perte" : `${n} pertes d'affilée`} dans la journée`,
						variant: { key: "losses", value: n },
					});
				else {
					streak = t.pnl < 0 ? streak + 1 : 0;
					if (streak >= n) stopped = true;
				}
			}
		}
		for (const n of TRADE_LIMITS)
			day.forEach((t, i) => {
				if (i >= n)
					flag(t, `trades:${n}`, {
						group: "limit",
						label: `Au plus ${n} trades par jour`,
						variant: { key: "trades", value: n },
					});
			});
	}

	const totals = new Map<string, { trades: number; pnl: number }>();
	for (const t of sorted)
		for (const id of flags.get(t.id) ?? []) {
			const s = totals.get(id) ?? { trades: 0, pnl: 0 };
			s.trades++;
			s.pnl += t.pnl;
			totals.set(id, s);
		}
	const scenarios: Scenario[] = [...meta.values()]
		.map((m) => {
			const s = totals.get(m.id) ?? { trades: 0, pnl: 0 };
			return { ...m, trades: s.trades, pnl: round2(s.pnl) };
		})
		// Ce qui t'a coûté le plus d'abord.
		.sort((a, b) => a.pnl - b.pnl);

	return {
		scenarios,
		trades: sorted.map(
			(t): WhatIfTrade => ({
				day: t.day,
				pnl: t.pnl,
				flags: flags.get(t.id) ?? [],
			}),
		),
	};
}
export type WhatIf = ReturnType<typeof buildWhatIf>;

/** Résultat réel et hypothétique (trades des scénarios choisis retirés), jour par jour. */
export function applyWhatIf(trades: WhatIfTrade[], selected: string[]) {
	const chosen = new Set(selected);
	const days = new Map<string, { real: number; whatIf: number }>();
	let removed = 0;
	let removedPnl = 0;
	for (const t of trades) {
		const d = days.get(t.day) ?? { real: 0, whatIf: 0 };
		d.real += t.pnl;
		if (t.flags.some((f) => chosen.has(f))) {
			removed++;
			removedPnl += t.pnl;
		} else d.whatIf += t.pnl;
		days.set(t.day, d);
	}
	let real = 0;
	let whatIf = 0;
	const curve = [...days.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([day, d]) => {
			real += d.real;
			whatIf += d.whatIf;
			return { day, real: round2(real), whatIf: round2(whatIf) };
		});
	return {
		real: round2(real),
		whatIf: round2(whatIf),
		removed,
		removedPnl: round2(removedPnl),
		curve,
	};
}

// ---------------------------------------------------------------------------
// Schémas

export type Pattern = {
	id: string;
	tone: "bad" | "good";
	title: string;
	detail: string;
	/** Argent en jeu (négatif : ce que ça coûte) : sert à classer. */
	impact: number;
	/** Filtre de la liste des trades (paramètres d'URL), quand il existe. */
	filter?: Record<string, string>;
};

/** En dessous, on ne cherche rien : trop peu de trades pour conclure. */
export const MIN_TRADES = 20;
/** Taille minimale d'un groupe comparé (« le vendredi », « hors plan »…). */
const MIN_GROUP = 8;
/** Pour les situations plus rares (après 2 pertes d'affilée…). */
const MIN_RARE = 6;
const QUICK_AFTER_LOSS_MS = 15 * 60_000;

type Group = { n: number; wins: number; pnl: number };
function group(trades: InsightTrade[]): Group {
	return {
		n: trades.length,
		wins: trades.filter((t) => t.pnl > 0).length,
		pnl: round2(trades.reduce((s, t) => s + t.pnl, 0)),
	};
}
const winRate = (g: Group) => (g.n ? g.wins / g.n : 0);
const avg = (g: Group) => (g.n ? g.pnl / g.n : 0);

const WEEKDAYS = [
	"lundi",
	"mardi",
	"mercredi",
	"jeudi",
	"vendredi",
	"samedi",
	"dimanche",
];

function formatters(currency: string) {
	const nf = (signed: boolean) =>
		new Intl.NumberFormat("fr-FR", {
			style: "currency",
			currency,
			currencyDisplay: "narrowSymbol",
			maximumFractionDigits: 0,
			signDisplay: signed ? "exceptZero" : "auto",
		});
	const signed = nf(true);
	const plain = nf(false);
	// Vrai signe moins (−), comme dans le reste de l'app.
	const minus = (s: string) => s.replace("-", "\u2212");
	return {
		money: (n: number) => minus(signed.format(n)),
		amount: (n: number) => plain.format(Math.abs(n)),
		pct: (r: number) => `${Math.round(r * 100)} %`,
		trades: (n: number) => `${n} trade${n > 1 ? "s" : ""}`,
	};
}

function duration(ms: number) {
	const min = Math.round(ms / 60_000);
	if (min < 60) return `${Math.max(1, min)} min`;
	const h = Math.floor(min / 60);
	if (h < 24) return `${h} h ${String(min % 60).padStart(2, "0")}`;
	return `${Math.round(h / 24)} j`;
}

function median(values: number[]) {
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

/**
 * Ce qui ressort nettement des trades. Chaque schéma compare des groupes assez
 * grands et ne parle que si l'écart est net : ce sont des observations, pas des
 * prédictions.
 */
export function detectPatterns(trades: InsightTrade[], currency: string) {
	const f = formatters(currency);
	const sorted = chronological(trades);
	const all = group(sorted);
	if (all.n < MIN_TRADES)
		return { enough: false as const, needed: MIN_TRADES - all.n, patterns: [] };

	const patterns: Pattern[] = [];
	const days = [...byDay(sorted).values()];

	// 1. Après 2 pertes d'affilée dans la journée.
	const afterLosses = days.flatMap((day) =>
		day.filter(
			(_, i) =>
				i >= 2 && (day[i - 1]?.pnl ?? 0) < 0 && (day[i - 2]?.pnl ?? 0) < 0,
		),
	);
	const tilt = group(afterLosses);
	if (
		tilt.n >= MIN_RARE &&
		tilt.pnl < 0 &&
		winRate(tilt) <= winRate(all) - 0.15
	)
		patterns.push({
			id: "after-losses",
			tone: "bad",
			title: "Après 2 pertes d'affilée, tu perds pied",
			detail: `Le trade suivant ne gagne que ${f.pct(winRate(tilt))} du temps (${f.pct(winRate(all))} d'habitude) : ${f.money(tilt.pnl)} sur ${f.trades(tilt.n)}.`,
			impact: tilt.pnl,
		});

	// 2. Repartir moins de 15 minutes après une perte.
	const quick = days.flatMap((day) =>
		day.filter((t) =>
			day.some(
				(u) =>
					u !== t &&
					u.pnl < 0 &&
					u.closedAt !== null &&
					u.closedAt <= t.openedAt &&
					t.openedAt - u.closedAt <= QUICK_AFTER_LOSS_MS,
			),
		),
	);
	const quickSet = new Set(quick);
	const revenge = group(quick);
	const calmer = group(sorted.filter((t) => !quickSet.has(t)));
	if (
		revenge.n >= MIN_RARE &&
		revenge.pnl < 0 &&
		winRate(revenge) <= winRate(calmer) - 0.1
	)
		patterns.push({
			id: "quick-after-loss",
			tone: "bad",
			title: "Tu repars trop vite après une perte",
			detail: `Les trades pris moins de 15 min après une perte : ${f.pct(winRate(revenge))} de réussite, ${f.money(revenge.pnl)} sur ${f.trades(revenge.n)}.`,
			impact: revenge.pnl,
		});

	// 3. Trop de trades dans la journée.
	const late = group(days.flatMap((day) => day.slice(3)));
	const early = group(days.flatMap((day) => day.slice(0, 3)));
	if (late.n >= MIN_GROUP && late.pnl < 0 && avg(late) < avg(early))
		patterns.push({
			id: "overtrading",
			tone: "bad",
			title: "Au-delà de 3 trades par jour, ça se gâte",
			detail: `À partir du 4e trade de la journée : ${f.money(late.pnl)} sur ${f.trades(late.n)}. Les 3 premiers de chaque jour : ${f.money(early.pnl)}.`,
			impact: late.pnl,
		});

	// 4. Pertes gardées plus longtemps que les gains.
	const timed = sorted.filter(
		(t) =>
			t.closedAt !== null &&
			t.closedAt > t.openedAt &&
			t.closedAt - t.openedAt < 7 * 86_400_000,
	);
	const winTimes = timed
		.filter((t) => t.pnl > 0)
		.map((t) => (t.closedAt ?? 0) - t.openedAt);
	const losers = timed.filter((t) => t.pnl < 0);
	const lossTimes = losers.map((t) => (t.closedAt ?? 0) - t.openedAt);
	if (winTimes.length >= MIN_GROUP && lossTimes.length >= MIN_GROUP) {
		const w = median(winTimes);
		const l = median(lossTimes);
		if (w > 0 && l / w >= 1.5) {
			const dragged = group(
				losers.filter((t) => (t.closedAt ?? 0) - t.openedAt > w * 1.5),
			);
			patterns.push({
				id: "hold-losers",
				tone: "bad",
				title: "Tu gardes tes pertes plus longtemps que tes gains",
				detail: `${(l / w).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} fois plus longtemps : ${duration(l)} pour une perte, ${duration(w)} pour un gain (valeurs médianes).`,
				impact: dragged.pnl,
			});
		}
	}

	// 5. Augmenter la taille juste après une perte.
	const resized: { ratio: number; afterLoss: boolean; next: InsightTrade }[] =
		[];
	for (const day of days)
		for (let i = 1; i < day.length; i++) {
			const prev = day[i - 1];
			const next = day[i];
			if (
				prev?.quantity &&
				next?.quantity &&
				prev.symbol === next.symbol &&
				prev.pnl !== 0
			)
				resized.push({
					ratio: next.quantity / prev.quantity,
					afterLoss: prev.pnl < 0,
					next,
				});
		}
	const afterLoss = resized.filter((r) => r.afterLoss);
	const afterWin = resized.filter((r) => !r.afterLoss);
	const mean = (rs: typeof resized) =>
		rs.reduce((s, r) => s + r.ratio, 0) / (rs.length || 1);
	if (
		afterLoss.length >= MIN_RARE &&
		mean(afterLoss) >= 1.25 &&
		mean(afterLoss) > mean(afterWin) + 0.15
	) {
		const bigger = group(
			afterLoss.filter((r) => r.ratio > 1).map((r) => r.next),
		);
		patterns.push({
			id: "size-after-loss",
			tone: "bad",
			title: "Tu augmentes ta taille après une perte",
			detail: `En moyenne +${f.pct(mean(afterLoss) - 1)} sur le trade suivant (${afterLoss.length} fois). Ces trades plus gros : ${f.money(bigger.pnl)}.`,
			impact: Math.min(0, bigger.pnl),
		});
	}

	// 6. Hors plan.
	const onPlan = group(sorted.filter((t) => t.followedPlan === true));
	const offPlan = group(sorted.filter((t) => t.followedPlan === false));
	if (
		onPlan.n >= MIN_RARE &&
		offPlan.n >= MIN_RARE &&
		offPlan.pnl < 0 &&
		avg(offPlan) < avg(onPlan)
	)
		patterns.push({
			id: "off-plan",
			tone: "bad",
			title: "Hors de ton plan, tu perds ton avantage",
			detail: `Plan suivi : ${f.pct(winRate(onPlan))} de réussite, ${f.money(onPlan.pnl)}. Hors plan : ${f.pct(winRate(offPlan))}, ${f.money(offPlan.pnl)}.`,
			impact: offPlan.pnl,
		});

	// 7. L'émotion à risque la plus chère.
	const emotions = new Map<EmotionBefore, InsightTrade[]>();
	for (const t of sorted)
		if (t.emotionBefore && EMOTION_BEFORE_INFO[t.emotionBefore].risky)
			emotions.set(t.emotionBefore, [
				...(emotions.get(t.emotionBefore) ?? []),
				t,
			]);
	const worstEmotion = [...emotions.entries()]
		.map(([e, list]) => ({ e, g: group(list) }))
		.filter(({ g }) => g.n >= 5 && g.pnl < 0)
		.sort((a, b) => a.g.pnl - b.g.pnl)[0];
	if (worstEmotion) {
		const info = EMOTION_BEFORE_INFO[worstEmotion.e];
		patterns.push({
			id: "worst-emotion",
			tone: "bad",
			title: `${info.label} : l'émotion qui te coûte le plus`,
			detail: `${f.trades(worstEmotion.g.n)} ${info.reason ?? ""}, ${f.pct(winRate(worstEmotion.g))} de réussite : ${f.money(worstEmotion.g.pnl)}.`,
			impact: worstEmotion.g.pnl,
			filter: { emotion: worstEmotion.e },
		});
	}

	// 8. L'erreur la plus chère.
	const mistakes = new Map<string, InsightTrade[]>();
	for (const t of sorted)
		for (const m of t.mistakes)
			mistakes.set(m, [...(mistakes.get(m) ?? []), t]);
	const worstMistake = [...mistakes.entries()]
		.map(([name, list]) => ({ name, g: group(list) }))
		.filter(({ g }) => g.n >= 4 && g.pnl < 0)
		.sort((a, b) => a.g.pnl - b.g.pnl)[0];
	if (worstMistake)
		patterns.push({
			id: "worst-mistake",
			tone: "bad",
			title: `« ${worstMistake.name} » : ton erreur la plus chère`,
			detail: `${f.trades(worstMistake.g.n)}, ${f.money(worstMistake.g.pnl)} au total.`,
			impact: worstMistake.g.pnl,
			filter: { erreur: worstMistake.name },
		});

	// 9. Jour de la semaine et créneau horaire qui coûtent (le reste étant positif).
	const worstSlice = (
		key: (t: InsightTrade) => number,
	): { k: number; g: Group; rest: Group } | undefined => {
		const slices = new Map<number, InsightTrade[]>();
		for (const t of sorted)
			slices.set(key(t), [...(slices.get(key(t)) ?? []), t]);
		return [...slices.entries()]
			.map(([k, list]) => ({
				k,
				g: group(list),
				rest: group(sorted.filter((t) => key(t) !== k)),
			}))
			.filter(({ g, rest }) => g.n >= MIN_GROUP && g.pnl < 0 && rest.pnl > 0)
			.sort((a, b) => a.g.pnl - b.g.pnl)[0];
	};
	const weekday = worstSlice((t) => t.weekday);
	if (weekday) {
		const name = WEEKDAYS[weekday.k - 1] ?? "";
		patterns.push({
			id: "weekday",
			tone: "bad",
			title: `Le ${name} te coûte cher`,
			detail: `${f.money(weekday.g.pnl)} sur ${f.trades(weekday.g.n)} le ${name}. Les autres jours : ${f.money(weekday.rest.pnl)}.`,
			impact: weekday.g.pnl,
		});
	}
	const hour = worstSlice((t) => t.hour);
	if (hour)
		patterns.push({
			id: "hour",
			tone: "bad",
			title: `Entre ${hour.k} h et ${hour.k + 1} h, tu perds`,
			detail: `${f.money(hour.g.pnl)} sur ${f.trades(hour.g.n)} ouverts sur ce créneau. Le reste de la journée : ${f.money(hour.rest.pnl)}.`,
			impact: hour.g.pnl,
		});

	// 10. Ce qui marche : le meilleur créneau horaire.
	const hours = new Map<number, InsightTrade[]>();
	for (const t of sorted) hours.set(t.hour, [...(hours.get(t.hour) ?? []), t]);
	const bestHour = [...hours.entries()]
		.map(([k, list]) => ({ k, g: group(list) }))
		.filter(
			({ g }) =>
				g.n >= MIN_GROUP && g.pnl > 0 && winRate(g) >= winRate(all) + 0.1,
		)
		.sort((a, b) => b.g.pnl - a.g.pnl)[0];
	if (bestHour)
		patterns.push({
			id: "best-hour",
			tone: "good",
			title: `Ton meilleur créneau : ${bestHour.k} h – ${bestHour.k + 1} h`,
			detail: `${f.pct(winRate(bestHour.g))} de réussite et ${f.money(bestHour.g.pnl)} sur ${f.trades(bestHour.g.n)}.`,
			impact: bestHour.g.pnl,
		});

	// Ce qui coûte le plus d'abord, puis ce qui marche.
	patterns.sort((a, b) =>
		a.tone === b.tone
			? a.tone === "bad"
				? a.impact - b.impact
				: b.impact - a.impact
			: a.tone === "bad"
				? -1
				: 1,
	);
	return { enough: true as const, needed: 0, patterns };
}
