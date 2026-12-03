/**
 * Suivi prop firm : où en est un challenge ou un compte financé par rapport aux
 * règles de la firme (objectif, perte max du jour, perte max totale…).
 * Le trader recopie les règles de SA firme ; aucune règle de firme n'est codée ici.
 * Calcul sur les trades clôturés : une perte latente (position ouverte) n'est pas vue.
 */
import { z } from "zod";

const limit = z
	.object({
		value: z.number().finite().positive().max(1e12),
		unit: z.enum(["pct", "amount"]),
	})
	.refine((l) => l.unit === "amount" || l.value <= 100, {
		message: "100 % maximum.",
	});
export type PropLimit = z.infer<typeof limit>;

export const propRulesSchema = z.object({
	/** Objectif de profit (challenge). */
	profitTarget: limit.nullable(),
	/** Perte max sur une journée (résultat du jour). */
	dailyLoss: limit.nullable(),
	/** Perte max totale. */
	maxLoss: limit.nullable(),
	/** Fixe : depuis le capital de départ. Suiveuse : depuis le plus haut solde de fin de journée. */
	maxLossMode: z.enum(["static", "trailing"]),
	/** Jours de trading minimum (jours avec au moins un trade clôturé). */
	minDays: z.number().int().min(1).max(365).nullable(),
	/** Règle de cohérence : le meilleur jour ne dépasse pas ce % du profit total. */
	consistency: z.number().int().min(1).max(100).nullable(),
});
export type PropRules = z.infer<typeof propRulesSchema>;

export const PROP_KINDS = ["prop_challenge", "prop_funded"] as const;
export const isPropKind = (kind: string) =>
	(PROP_KINDS as readonly string[]).includes(kind);

/** Une règle au moins est renseignée. */
export const hasPropRules = (r: PropRules | null): r is PropRules =>
	!!r &&
	!!(r.profitTarget || r.dailyLoss || r.maxLoss || r.minDays || r.consistency);

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Montant d'une limite (un % s'applique au capital de départ). */
export const limitAmount = (l: PropLimit, initialBalance: number) =>
	round2(l.unit === "pct" ? (initialBalance * l.value) / 100 : l.value);

export type PropTrade = {
	/** Jour du trade (AAAA-MM-JJ) dans le fuseau du trader. */
	day: string;
	pnl: number;
};

export type PropBreach = {
	rule: "dailyLoss" | "maxLoss";
	day: string;
};

/**
 * État d'un compte prop firm. Fonction pure.
 * @param trades trades clôturés, dans l'ordre chronologique
 * @param today jour courant (AAAA-MM-JJ) dans le fuseau du trader
 */
export function computePropStatus(input: {
	initialBalance: number;
	rules: PropRules;
	trades: PropTrade[];
	today: string;
}) {
	const { initialBalance: initial, rules, trades, today } = input;
	const target = rules.profitTarget
		? limitAmount(rules.profitTarget, initial)
		: null;
	const daily = rules.dailyLoss ? limitAmount(rules.dailyLoss, initial) : null;
	const maxLoss = rules.maxLoss ? limitAmount(rules.maxLoss, initial) : null;
	const trailing = rules.maxLossMode === "trailing";

	let balance = initial;
	// Plus haut solde de fin de journée (perte max suiveuse).
	let peak = initial;
	let day: string | null = null;
	let dayPnl = 0;
	let breach: PropBreach | null = null;
	const byDay = new Map<string, number>();

	// Plancher de la perte max : il suit le plus haut solde, sans dépasser le capital de départ.
	const floorOf = (p: number) =>
		maxLoss === null
			? null
			: trailing
				? Math.min(initial, p - maxLoss)
				: initial - maxLoss;

	for (const t of trades) {
		if (t.day !== day) {
			if (day !== null) peak = Math.max(peak, balance);
			day = t.day;
			dayPnl = 0;
		}
		balance += t.pnl;
		dayPnl += t.pnl;
		byDay.set(t.day, (byDay.get(t.day) ?? 0) + t.pnl);
		if (breach) continue;
		if (daily !== null && dayPnl <= -daily)
			breach = { rule: "dailyLoss", day: t.day };
		const floor = floorOf(peak);
		if (!breach && floor !== null && balance <= floor)
			breach = { rule: "maxLoss", day: t.day };
	}
	// La journée en cours ne fait pas encore monter le plancher.
	if (day !== null && day !== today) peak = Math.max(peak, balance);

	const profit = round2(balance - initial);
	const todayPnl = round2(byDay.get(today) ?? 0);
	const floor = floorOf(peak);
	const tradingDays = byDay.size;
	const bestDay = Math.max(0, ...byDay.values());
	const share = profit > 0 ? bestDay / profit : null;
	const consistencyOk =
		rules.consistency === null ||
		share === null ||
		share * 100 <= rules.consistency;
	const daysOk = rules.minDays === null || tradingDays >= rules.minDays;
	const targetReached = target !== null && profit >= target;

	return {
		status: breach
			? ("failed" as const)
			: targetReached && daysOk && consistencyOk
				? ("passed" as const)
				: ("active" as const),
		breach,
		balance: round2(balance),
		profit,
		target:
			target === null
				? null
				: {
						amount: target,
						progress: clamp01(profit / target),
						remaining: round2(Math.max(0, target - profit)),
					},
		daily:
			daily === null
				? null
				: {
						limit: daily,
						today: todayPnl,
						/** Ce qu'on peut encore perdre aujourd'hui. */
						remaining: round2(Math.max(0, daily + todayPnl)),
						used: clamp01(-todayPnl / daily),
					},
		maxLoss:
			maxLoss === null || floor === null
				? null
				: {
						limit: maxLoss,
						mode: rules.maxLossMode,
						floor: round2(floor),
						/** Ce qu'on peut encore perdre avant le plancher. */
						remaining: round2(Math.max(0, balance - floor)),
						used: clamp01(1 - (balance - floor) / maxLoss),
					},
		days: { count: tradingDays, min: rules.minDays, ok: daysOk },
		consistency:
			rules.consistency === null
				? null
				: {
						max: rules.consistency,
						bestDay: round2(bestDay),
						share,
						ok: consistencyOk,
					},
	};
}
export type PropStatus = ReturnType<typeof computePropStatus>;

const fmt = (n: number, currency: string) =>
	new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency,
		currencyDisplay: "narrowSymbol",
		maximumFractionDigits: 0,
	}).format(n);

/** Alertes après un trade : règle cassée, ou marge qui fond (70 % utilisés). */
export function propAlerts(s: PropStatus, account: string, currency: string) {
	const alerts: string[] = [];
	if (s.breach) {
		alerts.push(
			s.breach.rule === "dailyLoss"
				? `${account} : la perte max du jour est atteinte. Arrête-toi pour aujourd'hui.`
				: `${account} : la perte max du compte est atteinte.`,
		);
		return alerts;
	}
	if (s.daily && s.daily.used >= 0.7)
		alerts.push(
			`${account} : il te reste ${fmt(s.daily.remaining, currency)} avant la perte max du jour.`,
		);
	if (s.maxLoss && s.maxLoss.used >= 0.7)
		alerts.push(
			`${account} : il te reste ${fmt(s.maxLoss.remaining, currency)} avant la perte max du compte.`,
		);
	return alerts;
}
