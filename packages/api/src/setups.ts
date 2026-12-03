/**
 * Stratégies (setups) : le trader décrit ses setups et leurs règles, puis coche
 * à chaque trade celles qu'il a respectées. On mesure ce que rapporte chaque
 * stratégie, et ce que coûte une règle sautée.
 * Les règles ont un identifiant stable : les trades y font référence (rulesFollowed).
 */
import type { Database } from "@journal-trading/db";
import { setup } from "@journal-trading/db/schema/index";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

export const MAX_SETUPS = 50;
export const MAX_SETUP_RULES = 15;

const collapse = (s: string) => s.replace(/\s+/g, " ");

export const setupInput = z.object({
	name: z
		.string()
		.trim()
		.min(1, "Donne un nom à ta stratégie.")
		.max(60, "60 caractères maximum.")
		.transform(collapse),
	description: z.string().trim().max(1000).nullable().default(null),
	rules: z
		.array(
			z.object({
				/** Absent pour une nouvelle règle. */
				id: z.string().max(64).optional(),
				label: z
					.string()
					.trim()
					.min(1, "Écris la règle.")
					.max(120, "120 caractères maximum.")
					.transform(collapse),
			}),
		)
		.max(MAX_SETUP_RULES, `${MAX_SETUP_RULES} règles maximum.`)
		.default([]),
});
export type SetupInput = z.infer<typeof setupInput>;
export type SetupRule = { id: string; label: string };

/** Règles cochées sur un trade (identifiants), envoyées par le formulaire. */
export const rulesFollowedInput = z
	.array(z.string().max(64))
	.max(MAX_SETUP_RULES)
	.default([]);

/**
 * Garde l'identifiant des règles qui existaient déjà (les trades y font
 * référence) et en donne un aux nouvelles.
 */
export function withRuleIds(
	rules: SetupInput["rules"],
	existing: SetupRule[] = [],
): SetupRule[] {
	const known = new Set(existing.map((r) => r.id));
	const used = new Set<string>();
	return rules.map((r) => {
		const id =
			r.id && known.has(r.id) && !used.has(r.id) ? r.id : crypto.randomUUID();
		used.add(id);
		return { id, label: r.label };
	});
}

/** Règles cochées qui existent encore, et ce qu'en retient le score. */
export function followedOf(rules: SetupRule[] | null, followed: string[]) {
	if (!rules) return { ids: [] as string[], score: null };
	const checked = new Set(followed);
	const ids = rules.filter((r) => checked.has(r.id)).map((r) => r.id);
	return {
		ids,
		score: rules.length ? { total: rules.length, followed: ids.length } : null,
	};
}

/** Stratégie du trader (archivée ou non), ou null. */
export async function ownedSetup(db: Database, userId: string, id: string) {
	const [row] = await db
		.select({
			id: setup.id,
			name: setup.name,
			rules: setup.rules,
			archivedAt: setup.archivedAt,
		})
		.from(setup)
		.where(and(eq(setup.id, id), eq(setup.userId, userId)));
	return row ?? null;
}

// --- Statistiques ----------------------------------------------------------

export type SetupTrade = {
	closed: boolean;
	pnl: number | null;
	r: number | null;
	currency: string;
	rulesFollowed: string[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

type Bucket = { trades: number; wins: number; pnl: Record<string, number> };
const bucket = (): Bucket => ({ trades: 0, wins: 0, pnl: {} });

function addPnl(pnl: Record<string, number>, currency: string, value: number) {
	pnl[currency] = round2((pnl[currency] ?? 0) + value);
}

function add(b: Bucket, t: SetupTrade & { pnl: number }) {
	b.trades++;
	if (t.pnl > 0) b.wins++;
	addPnl(b.pnl, t.currency, t.pnl);
}

const summary = (b: Bucket) => ({
	trades: b.trades,
	wins: b.wins,
	winRate: b.trades ? b.wins / b.trades : null,
	pnl: b.pnl,
});

/**
 * Bilan d'une stratégie sur ses trades. Seuls les trades clôturés comptent dans
 * les résultats. Le résultat est donné par devise (comptes en USD et en EUR).
 */
export function computeSetupStats(rules: SetupRule[], trades: SetupTrade[]) {
	const all = bucket();
	const allFollowed = bucket();
	const skipped = bucket();
	const perRule = new Map(
		rules.map((r) => [
			r.id,
			{ followed: 0, skipped: 0, skippedPnl: {} as Record<string, number> },
		]),
	);
	let open = 0;
	let rSum = 0;
	let rCount = 0;

	for (const t of trades) {
		if (!t.closed || t.pnl === null) {
			open++;
			continue;
		}
		const closed = { ...t, pnl: t.pnl };
		add(all, closed);
		if (t.r !== null) {
			rSum += t.r;
			rCount++;
		}
		if (rules.length === 0) continue;
		const checked = new Set(t.rulesFollowed);
		add(rules.every((r) => checked.has(r.id)) ? allFollowed : skipped, closed);
		for (const r of rules) {
			const s = perRule.get(r.id);
			if (!s) continue;
			if (checked.has(r.id)) s.followed++;
			else {
				s.skipped++;
				addPnl(s.skippedPnl, t.currency, t.pnl);
			}
		}
	}

	return {
		...summary(all),
		open,
		/** R moyen, sur les trades dont le R est connu (prix et stop renseignés). */
		avgR: rCount ? round2(rSum / rCount) : null,
		rCount,
		/** Toutes les règles respectées, ou au moins une sautée. Null sans règle. */
		adherence: rules.length
			? { followed: summary(allFollowed), skipped: summary(skipped) }
			: null,
		rules: rules.map((r) => {
			const s = perRule.get(r.id) ?? {
				followed: 0,
				skipped: 0,
				skippedPnl: {},
			};
			return { id: r.id, label: r.label, ...s };
		}),
	};
}
export type SetupStats = ReturnType<typeof computeSetupStats>;
