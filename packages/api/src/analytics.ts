import type { Database } from "@journal-trading/db";
import { funnelEvent } from "@journal-trading/db/schema/index";
import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";

/**
 * Suivi du parcours : landing → inscription → onboarding → diagnostic → paywall → paiement.
 * Avant l'inscription, on compte sans suivre personne (pas de cookie, pas d'identifiant) ;
 * après, chaque événement est rattaché au compte (supprimé avec lui).
 */

/** Lignes d'une requête SQL brute (le pilote peut renvoyer un ou plusieurs résultats). */
async function q(db: Database, query: SQL) {
	const result: unknown = await db.execute(query);
	const last = Array.isArray(result) ? result[result.length - 1] : result;
	return ((last as { rows?: unknown[] } | undefined)?.rows ?? []) as Record<
		string,
		unknown
	>[];
}

/** Événements envoyés par le navigateur. `anonymous` : acceptés sans être connecté. */
export const CLIENT_EVENTS = {
	landing_view: { anonymous: true },
	/** props.depth : 25, 50, 75 ou 100 (% de la page parcourue). */
	landing_scroll: { anonymous: true },
	/** props.chapter : 1, 2 ou 3 (chapitre de la démo animée vu). */
	demo_chapter: { anonymous: true },
	/** props.location : hero, header, final, google… */
	cta_click: { anonymous: true },
	/** props.mode : signup ou signin. */
	login_view: { anonymous: true },
	/** Provenance du compte, envoyée juste après l'inscription (props.source). */
	signup_source: { anonymous: false },
	/** props.step (1 à 4), props.key (question). */
	onboarding_step: { anonymous: false },
	diagnostic_view: { anonymous: false },
	diagnostic_cta: { anonymous: false },
	paywall_view: { anonymous: false },
	/** props.interval : month ou year. */
	paywall_interval: { anonymous: false },
	/** props.offer, props.interval. */
	paywall_plan_click: { anonymous: false },
	/** props.seconds : temps passé sur le paywall avant de le quitter. */
	paywall_leave: { anonymous: false },
	/** props.reason, props.comment : réponse à « Qu'est-ce qui te retient ? ». */
	paywall_reason: { anonymous: false },
} as const;

export type ClientEventName = keyof typeof CLIENT_EVENTS;

/** Événements enregistrés par le serveur lui-même (fiables : pas de bloqueur de pub). */
export type ServerEventName =
	| "signup"
	| "onboarding_done"
	| "checkout_started"
	| "subscription_active"
	| "first_trade";

export { PAYWALL_REASONS } from "./paywall-reasons";

const propValue = z.union([
	z.string().max(300),
	z.number().finite(),
	z.boolean(),
]);

export const trackInput = z.object({
	name: z.string().max(40),
	path: z.string().max(200).nullish(),
	source: z.string().max(80).nullish(),
	props: z
		.record(z.string().max(40), propValue)
		.refine((p) => Object.keys(p).length <= 12)
		.nullish(),
});

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i;
const MOBILE = /mobi|android|iphone|ipad|ipod/i;

/** Provenance réduite à un mot court : « Instagram » → « instagram ». */
export function cleanSource(raw: string | undefined | null) {
	const s = (raw ?? "")
		.toLowerCase()
		.replace(/[^a-z0-9._-]/g, "")
		.slice(0, 40);
	return s || null;
}

/** Enregistre un événement (serveur). Ne fait jamais échouer l'action qui l'appelle. */
export async function recordEvent(
	db: Database,
	event: {
		name: ServerEventName | ClientEventName;
		userId?: string | null;
		path?: string | null;
		source?: string | null;
		device?: string | null;
		props?: Record<string, string | number | boolean>;
	},
) {
	try {
		await db.insert(funnelEvent).values({
			name: event.name,
			userId: event.userId ?? null,
			path: event.path ?? null,
			source: event.source ?? null,
			device: event.device ?? null,
			props: event.props ?? {},
		});
	} catch (error) {
		console.error("[suivi] événement non enregistré", event.name, error);
	}
}

/**
 * Événement envoyé par le navigateur : vérifié (nom connu, taille limitée, pas un robot),
 * rattaché au compte s'il y a une session. Renvoie false s'il est ignoré.
 */
export async function recordClientEvent(
	db: Database,
	input: {
		body: unknown;
		userId: string | null;
		userAgent: string;
	},
) {
	if (BOT.test(input.userAgent)) return false;
	const parsed = trackInput.safeParse(input.body);
	if (!parsed.success) return false;
	const { name, path, source, props } = parsed.data;
	if (!(name in CLIENT_EVENTS)) return false;
	const def = CLIENT_EVENTS[name as ClientEventName];
	if (!def.anonymous && !input.userId) return false;

	// Une seule provenance par compte : la première.
	if (name === "signup_source" && input.userId) {
		const existing = await q(
			db,
			sql`select 1 from funnel_event where user_id = ${input.userId} and name = 'signup_source' limit 1`,
		);
		if (existing.length > 0) return false;
	}

	await recordEvent(db, {
		name: name as ClientEventName,
		userId: input.userId,
		path: path?.split("?")[0] ?? null,
		source: cleanSource(source),
		device: MOBILE.test(input.userAgent) ? "mobile" : "desktop",
		props: props ?? {},
	});
	return true;
}

/** Premier trade du compte (saisi ou importé) : étape d'activation, enregistrée une fois. */
export async function recordFirstTrade(
	db: Database,
	userId: string,
	via: "manual" | "import",
) {
	try {
		const rows = await q(
			db,
			sql`
			select
				exists (select 1 from funnel_event where user_id = ${userId} and name = 'first_trade') as done,
				exists (select 1 from trade where user_id = ${userId}) as has_trade
		`,
		);
		const row = rows[0] as { done?: boolean; has_trade?: boolean } | undefined;
		if (row?.has_trade && !row.done)
			await recordEvent(db, { name: "first_trade", userId, props: { via } });
	} catch (error) {
		console.error("[suivi] premier trade non enregistré", error);
	}
}

// ---------------------------------------------------------------------------
// Lecture (page de suivi réservée à l'administrateur)

/** Étapes de l'entonnoir, dans l'ordre. */
export const FUNNEL_STEPS = [
	{ key: "visits", label: "Visites de la landing", kind: "visits" },
	{ key: "cta", label: "Clics sur « Créer mon compte »", kind: "visits" },
	{ key: "signups", label: "Inscriptions", kind: "people" },
	{ key: "onboarding", label: "Questions terminées", kind: "people" },
	{ key: "diagnostic", label: "Diagnostic vu", kind: "people" },
	{ key: "paywall", label: "Paywall vu", kind: "people" },
	{ key: "checkout", label: "Clic sur une offre", kind: "people" },
	{ key: "paid", label: "Abonnés", kind: "people" },
] as const;

export type FurthestStep =
	| "signup"
	| "onboarding"
	| "onboarding_done"
	| "diagnostic"
	| "paywall"
	| "checkout"
	| "paid";

type Range = { from: Date; to: Date; tz: string; admins: string[] };

/** Liste SQL des e-mails exclus (comptes de l'administrateur). */
const excluded = (admins: string[]) =>
	admins.length ? admins : ["__personne__"];

/** Inscrits de la période (hors comptes administrateur), avec leur provenance. */
const cohort = (r: Range) => sql`
	with cohort as (
		select distinct on (e.user_id)
			e.user_id, e.at as signed_up_at, e.props->>'method' as method, e.device,
			(select s.source from funnel_event s
				where s.user_id = e.user_id and s.name = 'signup_source'
				order by s.at limit 1) as source
		from funnel_event e
		join "user" u on u.id = e.user_id
		where e.name = 'signup' and e.at >= ${r.from} and e.at < ${r.to}
			and lower(u.email) not in ${excluded(r.admins)}
		order by e.user_id, e.at
	)`;

const reached = (event: string) => sql`exists (
	select 1 from funnel_event x where x.user_id = c.user_id and x.name = ${event}
)`;
const paidSql = sql`exists (
	select 1 from funnel_event x where x.user_id = c.user_id
		and x.name = 'subscription_active'
		and coalesce((x.props->>'dev')::boolean, false) = false
)`;

/** Événements de la période, hors comptes administrateur. */
const inRange = (r: Range) => sql`
	e.at >= ${r.from} and e.at < ${r.to}
	and (e.user_id is null or e.user_id not in (
		select id from "user" where lower(email) in ${excluded(r.admins)}
	))`;

const num = (v: unknown) => Number(v ?? 0);

export async function funnelOverview(db: Database, r: Range) {
	const [counts] = (await q(
		db,
		sql`
			${cohort(r)}
			select
				(select count(*) from funnel_event e where e.name = 'landing_view' and ${inRange(r)}) as visits,
				(select count(*) from funnel_event e where e.name = 'cta_click' and ${inRange(r)}) as cta,
				(select count(*) from cohort) as signups,
				(select count(*) from cohort c where ${reached("onboarding_done")}) as onboarding,
				(select count(*) from cohort c where ${reached("diagnostic_view")}) as diagnostic,
				(select count(*) from cohort c where ${reached("paywall_view")}) as paywall,
				(select count(*) from cohort c where ${reached("paywall_plan_click")} or ${reached("checkout_started")}) as checkout,
				(select count(*) from cohort c where ${paidSql}) as paid
		`,
	)) as Record<string, unknown>[];

	const funnel = FUNNEL_STEPS.map((s) => ({
		...s,
		count: num(counts?.[s.key]),
	}));

	const daily = (
		await q(
			db,
			sql`
			with days as (
				select generate_series(
					date_trunc('day', ${r.from}::timestamptz at time zone ${r.tz}),
					date_trunc('day', (${r.to}::timestamptz - interval '1 second') at time zone ${r.tz}),
					interval '1 day'
				)::date as day
			),
			ev as (
				select (e.at at time zone ${r.tz})::date as day, e.name, e.user_id, e.props
				from funnel_event e where ${inRange(r)}
			)
			select d.day::text as day,
				(select count(*) from ev where ev.day = d.day and ev.name = 'landing_view') as visits,
				(select count(*) from ev where ev.day = d.day and ev.name = 'cta_click') as cta,
				(select count(distinct ev.user_id) from ev where ev.day = d.day and ev.name = 'signup') as signups,
				(select count(distinct ev.user_id) from ev where ev.day = d.day and ev.name = 'paywall_view') as paywall,
				(select count(distinct ev.user_id) from ev where ev.day = d.day and ev.name = 'subscription_active'
					and coalesce((ev.props->>'dev')::boolean, false) = false) as paid
			from days d order by d.day
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			day: String(x.day),
			visits: num(x.visits),
			cta: num(x.cta),
			signups: num(x.signups),
			paywall: num(x.paywall),
			paid: num(x.paid),
		};
	});

	const sources = (
		await q(
			db,
			sql`
			${cohort(r)},
			visits as (
				select coalesce(e.source, 'direct') as source, count(*) as n
				from funnel_event e where e.name = 'landing_view' and ${inRange(r)}
				group by 1
			),
			people as (
				select coalesce(c.source, 'direct') as source, count(*) as signups,
					count(*) filter (where ${paidSql}) as paid
				from cohort c group by 1
			)
			select coalesce(v.source, p.source) as source,
				coalesce(v.n, 0) as visits, coalesce(p.signups, 0) as signups,
				coalesce(p.paid, 0) as paid
			from visits v full join people p on p.source = v.source
			order by visits desc, signups desc
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			source: String(x.source),
			visits: num(x.visits),
			signups: num(x.signups),
			paid: num(x.paid),
		};
	});

	const devices = (
		await q(
			db,
			sql`
			${cohort(r)}
			select d.device,
				(select count(*) from funnel_event e where e.name = 'landing_view'
					and e.device = d.device and ${inRange(r)}) as visits,
				(select count(*) from cohort c where c.device = d.device) as signups
			from (values ('desktop'), ('mobile')) as d(device)
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			device: String(x.device),
			visits: num(x.visits),
			signups: num(x.signups),
		};
	});

	const grouped = async (name: string, prop: string) =>
		(
			await q(
				db,
				sql`
				select e.props->>${prop} as value, count(*) as n
				from funnel_event e where e.name = ${name} and ${inRange(r)}
				group by 1 order by 2 desc
			`,
			)
		).map((row) => {
			const x = row as Record<string, unknown>;
			return { value: String(x.value ?? "?"), count: num(x.n) };
		});

	const onboarding = (
		await q(
			db,
			sql`
			${cohort(r)}
			select s.step,
				(select count(*) from cohort c where exists (
					select 1 from funnel_event x where x.user_id = c.user_id
						and x.name = 'onboarding_step' and x.props->>'step' = s.step::text
				)) as people
			from generate_series(1, 4) as s(step)
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return { step: num(x.step), people: num(x.people) };
	});

	const [paywallRow] = (await q(
		db,
		sql`
			select
				count(*) filter (where e.name = 'paywall_view') as views,
				count(distinct e.user_id) filter (where e.name = 'paywall_view') as people,
				avg(least((e.props->>'seconds')::numeric, 1800))
					filter (where e.name = 'paywall_leave') as avg_seconds,
				count(*) filter (where e.name = 'checkout_started') as checkouts
			from funnel_event e where ${inRange(r)}
		`,
	)) as Record<string, unknown>[];

	const plans = (
		await q(
			db,
			sql`
			select e.props->>'offer' as offer, e.props->>'interval' as interval, count(*) as n
			from funnel_event e where e.name = 'paywall_plan_click' and ${inRange(r)}
			group by 1, 2 order by 3 desc
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			offer: String(x.offer ?? "?"),
			interval: String(x.interval ?? "?"),
			count: num(x.n),
		};
	});

	const comments = (
		await q(
			db,
			sql`
			select e.at, e.props->>'reason' as reason, e.props->>'comment' as comment,
				u.name as user_name, e.user_id
			from funnel_event e left join "user" u on u.id = e.user_id
			where e.name = 'paywall_reason' and coalesce(e.props->>'comment', '') <> ''
				and ${inRange(r)}
			order by e.at desc limit 30
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			at: new Date(String(x.at)).toISOString(),
			reason: String(x.reason ?? ""),
			comment: String(x.comment ?? ""),
			userName: x.user_name ? String(x.user_name) : null,
			userId: x.user_id ? String(x.user_id) : null,
		};
	});

	return {
		funnel,
		daily,
		sources,
		devices,
		landing: {
			scroll: await grouped("landing_scroll", "depth"),
			chapters: await grouped("demo_chapter", "chapter"),
			cta: await grouped("cta_click", "location"),
		},
		onboarding,
		paywall: {
			views: num(paywallRow?.views),
			people: num(paywallRow?.people),
			avgSeconds:
				paywallRow?.avg_seconds == null
					? null
					: Math.round(num(paywallRow.avg_seconds)),
			checkouts: num(paywallRow?.checkouts),
			intervals: await grouped("paywall_interval", "interval"),
			plans,
			reasons: await grouped("paywall_reason", "reason"),
			comments,
		},
	};
}

/** Inscrits de la période, avec l'étape la plus loin atteinte. */
export async function funnelPeople(db: Database, r: Range) {
	const rows = (await q(
		db,
		sql`
			${cohort(r)}
			select c.user_id, c.signed_up_at, c.method, c.source, c.device,
				u.name, u.email,
				p.struggles,
				(select max(x.at) from funnel_event x where x.user_id = c.user_id) as last_at,
				(select max((x.props->>'step')::int) from funnel_event x
					where x.user_id = c.user_id and x.name = 'onboarding_step') as onboarding_step,
				(select x.props->>'reason' from funnel_event x
					where x.user_id = c.user_id and x.name = 'paywall_reason'
					order by x.at desc limit 1) as reason,
				${paidSql} as paid,
				${reached("paywall_plan_click")} or ${reached("checkout_started")} as checkout,
				${reached("paywall_view")} as paywall,
				${reached("diagnostic_view")} as diagnostic,
				${reached("onboarding_done")} as onboarding_done
			from cohort c
			join "user" u on u.id = c.user_id
			left join trader_profile p on p.user_id = c.user_id
			order by c.signed_up_at desc
			limit 300
		`,
	)) as Record<string, unknown>[];

	return rows.map((x) => {
		const furthest: FurthestStep = x.paid
			? "paid"
			: x.checkout
				? "checkout"
				: x.paywall
					? "paywall"
					: x.diagnostic
						? "diagnostic"
						: x.onboarding_done
							? "onboarding_done"
							: x.onboarding_step
								? "onboarding"
								: "signup";
		return {
			userId: String(x.user_id),
			name: String(x.name ?? ""),
			email: String(x.email ?? ""),
			signedUpAt: new Date(String(x.signed_up_at)).toISOString(),
			method: x.method ? String(x.method) : null,
			source: x.source ? String(x.source) : null,
			device: x.device ? String(x.device) : null,
			struggles: Array.isArray(x.struggles) ? (x.struggles as string[]) : [],
			lastAt: x.last_at ? new Date(String(x.last_at)).toISOString() : null,
			onboardingStep: x.onboarding_step == null ? null : num(x.onboarding_step),
			reason: x.reason ? String(x.reason) : null,
			furthest,
		};
	});
}

/** Parcours complet d'un inscrit, événement par événement. */
export async function funnelTimeline(db: Database, userId: string) {
	const user = (
		await q(
			db,
			sql`
			select u.id, u.name, u.email, u.created_at, p.markets, p.style, p.struggles, p.bad_month_loss
			from "user" u left join trader_profile p on p.user_id = u.id
			where u.id = ${userId}
		`,
		)
	)[0] as Record<string, unknown> | undefined;
	if (!user) return null;
	const events = (
		await q(
			db,
			sql`
			select e.at, e.name, e.path, e.source, e.device, e.props
			from funnel_event e where e.user_id = ${userId}
			order by e.at asc limit 500
		`,
		)
	).map((row) => {
		const x = row as Record<string, unknown>;
		return {
			at: new Date(String(x.at)).toISOString(),
			name: String(x.name),
			path: x.path ? String(x.path) : null,
			source: x.source ? String(x.source) : null,
			device: x.device ? String(x.device) : null,
			props: (x.props ?? {}) as Record<string, string | number | boolean>,
		};
	});
	return {
		user: {
			id: String(user.id),
			name: String(user.name ?? ""),
			email: String(user.email ?? ""),
			createdAt: new Date(String(user.created_at)).toISOString(),
			markets: (user.markets as string[] | null) ?? [],
			style: user.style ? String(user.style) : null,
			struggles: (user.struggles as string[] | null) ?? [],
			badMonthLoss: user.bad_month_loss ? String(user.bad_month_loss) : null,
		},
		events,
	};
}
