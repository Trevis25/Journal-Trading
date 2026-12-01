/**
 * Règles personnelles et alertes, sans IA.
 *
 * Module pur, partagé par l'API et les écrans : à partir des règles et des trades,
 * il trouve les trades « hors règle » (historique des alertes) et l'état du jour
 * (« 2 pertes d'affilée : stop »). Rien n'est stocké : tout se recalcule, donc les
 * alertes restent justes quand un trade est modifié ou supprimé.
 */

import {
	EMOTION_BEFORE_INFO,
	EMOTIONS_BEFORE,
	type EmotionBefore,
} from "./score";

export const RULE_TYPES = [
	"max_trades_per_day",
	"max_consecutive_losses",
	"max_daily_loss",
	"cooldown_after_loss",
	"trading_window",
	"require_stop",
	"avoid_emotions",
] as const;
export type RuleType = (typeof RULE_TYPES)[number];

export type RuleParams = {
	max_trades_per_day: { max: number };
	max_consecutive_losses: { max: number };
	/** Montant positif, dans la devise de chaque compte concerné. */
	max_daily_loss: { amount: number };
	cooldown_after_loss: { minutes: number };
	/** Heures locales « HH:MM ». Si fin < début, la plage passe minuit. */
	trading_window: { start: string; end: string };
	require_stop: Record<string, never>;
	avoid_emotions: { emotions: EmotionBefore[] };
};

export type Rule = {
	[K in RuleType]: {
		id: string;
		type: K;
		params: RuleParams[K];
		/** Null : la règle vaut pour chaque compte. */
		accountId: string | null;
		active: boolean;
		createdAt: string;
	};
}[RuleType];

/** Ce que l'app connaît d'un trade pour vérifier les règles. */
export type RuleTrade = {
	id: string;
	accountId: string;
	currency: string;
	symbol: string;
	openedAt: string;
	closedAt: string | null;
	/** Résultat net, null tant que le trade est ouvert. */
	pnl: number | null;
	stopPlaced: boolean | null;
	emotionBefore: EmotionBefore | null;
};

/** Modèles proposés à la création, avec les pièges d'onboarding qu'ils combattent. */
export const RULE_PRESETS: {
	type: RuleType;
	title: string;
	hint: string;
	params: RuleParams[RuleType];
	struggles: string[];
}[] = [
	{
		type: "max_consecutive_losses",
		title: "Stop après des pertes d'affilée",
		hint: "Après 2 pertes, la troisième vient souvent de la frustration.",
		params: { max: 2 },
		struggles: ["revenge"],
	},
	{
		type: "cooldown_after_loss",
		title: "Pause après une perte",
		hint: "Le meilleur antidote au revenge trading.",
		params: { minutes: 15 },
		struggles: ["revenge"],
	},
	{
		type: "max_trades_per_day",
		title: "Nombre maximum de trades par jour",
		hint: "Moins de trades, mieux choisis.",
		params: { max: 3 },
		struggles: ["overtrading", "no_plan"],
	},
	{
		type: "max_daily_loss",
		title: "Perte maximale du jour",
		hint: "Indispensable en prop firm : protège ta limite journalière.",
		params: { amount: 500 },
		struggles: ["hold_losers", "revenge"],
	},
	{
		type: "avoid_emotions",
		title: "Pas de trade sous certaines émotions",
		hint: "Si tu coches FOMO ou revanche au check-in, tu n'entres pas.",
		params: { emotions: ["fomo", "revenge"] },
		struggles: ["fomo", "revenge"],
	},
	{
		type: "trading_window",
		title: "Plage horaire autorisée",
		hint: "Trade seulement aux heures où tu es le plus performant.",
		params: { start: "09:00", end: "12:00" },
		struggles: ["overtrading", "no_plan"],
	},
	{
		type: "require_stop",
		title: "Toujours un stop",
		hint: "Chaque trade a son stop dès l'entrée.",
		params: {},
		struggles: ["hold_losers", "cut_winners"],
	},
];

const money = (n: number, currency: string) =>
	new Intl.NumberFormat("fr-FR", {
		style: "currency",
		currency,
		currencyDisplay: "narrowSymbol",
		maximumFractionDigits: 0,
	})
		.format(n)
		.replace(/ /g, " ")
		.replace("-", "−");

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** « FOMO ou revanche » (sigles en capitales, le reste en minuscules). */
const emotionList = (emotions: EmotionBefore[]) => {
	const words = emotions.map((e) => {
		const label = EMOTION_BEFORE_INFO[e].label;
		return label === label.toUpperCase() ? label : label.toLowerCase();
	});
	return words.length > 1
		? `${words.slice(0, -1).join(", ")} ou ${words[words.length - 1]}`
		: (words[0] ?? "");
};

/**
 * La règle en une phrase : « Pas plus de 3 trades par jour ».
 * `currency` : devise du compte visé (perte maximale du jour).
 */
export function describeRule(
	rule: Pick<Rule, "type" | "params">,
	currency?: string,
) {
	const r = rule as Rule;
	switch (r.type) {
		case "max_trades_per_day":
			return `Pas plus de ${plural(r.params.max, "trade")} par jour`;
		case "max_consecutive_losses":
			return `Stop pour la journée après ${plural(r.params.max, "perte")} d'affilée`;
		case "max_daily_loss":
			return currency
				? `Stop pour la journée à ${money(-r.params.amount, currency)} de perte`
				: `Stop pour la journée à −${r.params.amount.toLocaleString("fr-FR")} de perte (dans la devise de chaque compte)`;
		case "cooldown_after_loss":
			return `Pause de ${r.params.minutes} minutes après une perte`;
		case "trading_window":
			return `Trader seulement de ${r.params.start} à ${r.params.end}`;
		case "require_stop":
			return "Toujours un stop dès l'entrée";
		case "avoid_emotions":
			return `Pas de trade sous ${emotionList(r.params.emotions)}`;
	}
}

// ---------------------------------------------------------------------------
// Heure locale

const formats = new Map<string, Intl.DateTimeFormat>();
/** Jour (AAAA-MM-JJ) et minute de la journée dans le fuseau du trader. */
export function local(iso: string | Date, tz: string) {
	let f = formats.get(tz);
	if (!f) {
		f = new Intl.DateTimeFormat("en-CA", {
			timeZone: tz,
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
		});
		formats.set(tz, f);
	}
	const p = Object.fromEntries(
		f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
	);
	return {
		day: `${p.year}-${p.month}-${p.day}`,
		minutes: Number(p.hour) * 60 + Number(p.minute),
		time: `${p.hour}:${p.minute}`,
	};
}

const toMinutes = (hhmm: string) => {
	const [h, m] = hhmm.split(":").map(Number);
	return (h ?? 0) * 60 + (m ?? 0);
};

const inWindow = (minutes: number, start: string, end: string) => {
	const s = toMinutes(start);
	const e = toMinutes(end);
	return s <= e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
};

const time = (iso: string) => Date.parse(iso);

/** Pertes d'affilée parmi les trades clôturés avant `at` (le plus récent en dernier). */
function lossStreak(closed: RuleTrade[], at: number) {
	const before = closed
		.filter((t) => t.closedAt && time(t.closedAt) <= at)
		.sort((a, b) => time(a.closedAt ?? "") - time(b.closedAt ?? ""));
	let streak = 0;
	for (let i = before.length - 1; i >= 0; i--) {
		if ((before[i]?.pnl ?? 0) < 0) streak++;
		else break;
	}
	return streak;
}

/** Résultat réalisé d'un compte sur la journée, avant l'instant `at`. */
const realizedBefore = (closed: RuleTrade[], accountId: string, at: number) =>
	closed
		.filter(
			(t) => t.accountId === accountId && t.closedAt && time(t.closedAt) <= at,
		)
		.reduce((s, t) => s + (t.pnl ?? 0), 0);

// ---------------------------------------------------------------------------
// Historique des alertes

export type Violation = {
	ruleId: string;
	tradeId: string;
	accountId: string;
	currency: string;
	symbol: string;
	openedAt: string;
	/** Jour d'ouverture, dans le fuseau du trader. */
	day: string;
	message: string;
	pnl: number | null;
};

/** Tous les trades qui enfreignent une règle, avec la raison. */
export function evaluateRules(
	rules: Rule[],
	trades: RuleTrade[],
	tz: string,
): Violation[] {
	const sorted = [...trades].sort(
		(a, b) => time(a.openedAt) - time(b.openedAt),
	);
	const dayOf = new Map(sorted.map((t) => [t.id, local(t.openedAt, tz).day]));
	const violations: Violation[] = [];

	for (const rule of rules) {
		const scoped = rule.accountId
			? sorted.filter((t) => t.accountId === rule.accountId)
			: sorted;
		const byDay = new Map<string, RuleTrade[]>();
		for (const t of scoped) {
			const day = dayOf.get(t.id) ?? "";
			byDay.set(day, [...(byDay.get(day) ?? []), t]);
		}
		const flag = (t: RuleTrade, message: string) =>
			violations.push({
				ruleId: rule.id,
				tradeId: t.id,
				accountId: t.accountId,
				currency: t.currency,
				symbol: t.symbol,
				openedAt: t.openedAt,
				day: dayOf.get(t.id) ?? "",
				message,
				pnl: t.pnl,
			});

		for (const dayTrades of byDay.values()) {
			const closed = dayTrades.filter((t) => t.closedAt && t.pnl !== null);
			dayTrades.forEach((t, index) => {
				const at = time(t.openedAt);
				switch (rule.type) {
					case "max_trades_per_day":
						if (index >= rule.params.max)
							flag(
								t,
								`${index + 1}e trade de la journée (limite ${rule.params.max})`,
							);
						break;
					case "max_consecutive_losses": {
						const streak = lossStreak(closed, at);
						if (streak >= rule.params.max)
							flag(t, `ouvert après ${plural(streak, "perte")} d'affilée`);
						break;
					}
					case "max_daily_loss": {
						const realized = realizedBefore(closed, t.accountId, at);
						if (realized <= -rule.params.amount)
							flag(
								t,
								`ouvert alors que la journée était à ${money(realized, t.currency)}`,
							);
						break;
					}
					case "cooldown_after_loss": {
						const lastLoss = scoped
							.filter(
								(o) =>
									o.id !== t.id &&
									(o.pnl ?? 0) < 0 &&
									o.closedAt &&
									time(o.closedAt) <= at &&
									at - time(o.closedAt) < rule.params.minutes * 60_000,
							)
							.map((o) => time(o.closedAt ?? ""))
							.sort((a, b) => b - a)[0];
						if (lastLoss !== undefined)
							flag(
								t,
								`ouvert ${Math.max(0, Math.round((at - lastLoss) / 60_000))} min après une perte`,
							);
						break;
					}
					case "trading_window": {
						const l = local(t.openedAt, tz);
						if (!inWindow(l.minutes, rule.params.start, rule.params.end))
							flag(t, `ouvert à ${l.time}, hors de ta plage`);
						break;
					}
					case "require_stop":
						if (t.stopPlaced === false) flag(t, "pris sans stop");
						break;
					case "avoid_emotions":
						if (
							t.emotionBefore &&
							rule.params.emotions.includes(t.emotionBefore)
						)
							flag(
								t,
								EMOTION_BEFORE_INFO[t.emotionBefore].reason ??
									`pris sous ${EMOTION_BEFORE_INFO[t.emotionBefore].label}`,
							);
						break;
				}
			});
		}
	}
	return violations.sort((a, b) => time(b.openedAt) - time(a.openedAt));
}

// ---------------------------------------------------------------------------
// État du jour (avant le prochain trade)

export type RuleLevel = "ok" | "warning" | "stop" | "info";
export type RuleStatus = { ruleId: string; level: RuleLevel; message: string };

/**
 * Où en est chaque règle active maintenant. `trades` : au moins ceux des deux
 * derniers jours (une pause peut chevaucher minuit).
 */
export function todayStatus(
	rules: Rule[],
	trades: RuleTrade[],
	tz: string,
	now: Date,
): RuleStatus[] {
	const today = local(now, tz).day;
	const at = now.getTime();
	return rules
		.filter((r) => r.active)
		.map((rule) => {
			const scoped = rule.accountId
				? trades.filter((t) => t.accountId === rule.accountId)
				: trades;
			const todays = scoped.filter((t) => local(t.openedAt, tz).day === today);
			const closedToday = scoped.filter(
				(t) =>
					t.closedAt && t.pnl !== null && local(t.closedAt, tz).day === today,
			);
			const status = (level: RuleLevel, message: string) => ({
				ruleId: rule.id,
				level,
				message,
			});
			switch (rule.type) {
				case "max_trades_per_day": {
					const n = todays.length;
					const max = rule.params.max;
					if (n >= max)
						return status(
							"stop",
							`Limite atteinte : ${n} trades sur ${max} aujourd'hui.`,
						);
					if (n === max - 1)
						return status(
							"warning",
							`Plus qu'un trade autorisé aujourd'hui (${n} sur ${max}).`,
						);
					return status(
						"ok",
						`${n} trade${n > 1 ? "s" : ""} sur ${max} aujourd'hui.`,
					);
				}
				case "max_consecutive_losses": {
					const streak = lossStreak(closedToday, at);
					const max = rule.params.max;
					if (streak >= max)
						return status(
							"stop",
							`${plural(streak, "perte")} d'affilée : stop pour aujourd'hui.`,
						);
					if (streak > 0 && streak === max - 1)
						return status(
							"warning",
							"Encore une perte et c'est stop pour aujourd'hui.",
						);
					return status(
						"ok",
						streak
							? `${plural(streak, "perte")} d'affilée sur ${max} autorisées.`
							: "Aucune perte d'affilée en cours.",
					);
				}
				case "max_daily_loss": {
					const accounts = [...new Set(scoped.map((t) => t.accountId))];
					const worst = accounts
						.map((id) => ({
							currency:
								scoped.find((t) => t.accountId === id)?.currency ?? "USD",
							realized: realizedBefore(closedToday, id, at),
						}))
						.sort((a, b) => a.realized - b.realized)[0];
					const limit = rule.params.amount;
					if (!worst || worst.realized > -limit * 0.8)
						return status(
							"ok",
							worst && worst.realized < 0
								? `Perte du jour : ${money(worst.realized, worst.currency)} sur ${money(-limit, worst.currency)} autorisés.`
								: "Pas de perte aujourd'hui.",
						);
					if (worst.realized <= -limit)
						return status(
							"stop",
							`Perte du jour : ${money(worst.realized, worst.currency)}. Limite atteinte, stop.`,
						);
					return status(
						"warning",
						`Perte du jour : ${money(worst.realized, worst.currency)}, proche de ta limite.`,
					);
				}
				case "cooldown_after_loss": {
					const lastLoss = scoped
						.filter(
							(t) => (t.pnl ?? 0) < 0 && t.closedAt && time(t.closedAt) <= at,
						)
						.map((t) => time(t.closedAt ?? ""))
						.sort((a, b) => b - a)[0];
					if (
						lastLoss !== undefined &&
						at - lastLoss < rule.params.minutes * 60_000
					) {
						const until = local(
							new Date(lastLoss + rule.params.minutes * 60_000),
							tz,
						).time;
						return status(
							"stop",
							`Pause après ta perte : pas de trade avant ${until}.`,
						);
					}
					return status("ok", "Pas de pause en cours.");
				}
				case "trading_window": {
					const { start, end } = rule.params;
					return inWindow(local(now, tz).minutes, start, end)
						? status("ok", `Tu es dans ta plage horaire (${start} – ${end}).`)
						: status("stop", `Hors de ta plage horaire (${start} – ${end}).`);
				}
				case "require_stop":
					return status("info", "Place ton stop dès l'entrée.");
				case "avoid_emotions":
					return status(
						"info",
						`Si tu ressens ${emotionList(rule.params.emotions)}, tu n'entres pas.`,
					);
			}
			// Type inconnu (ajouté en base avant le code) : un simple rappel.
			return status("info", describeRule(rule));
		});
}

export const RISKY_EMOTION_CHOICES = EMOTIONS_BEFORE.filter(
	(e) => EMOTION_BEFORE_INFO[e].risky,
);
