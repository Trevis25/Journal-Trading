import type { Database } from "@journal-trading/db";
import {
	accountKind,
	trade,
	tradingAccount,
} from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { ESSENTIEL_MAX_ACCOUNTS, type Plan } from "../access";
import { paidProcedure, proProcedure, router } from "../index";
import {
	computePropStatus,
	hasPropRules,
	isPropKind,
	type PropRules,
	propRulesSchema,
} from "../prop";
import {
	CURRENCIES,
	round2,
	scope,
	timezone,
	tradeDay,
	tradeMoment,
} from "../trading";

/** Garde-fou contre les abus : largement assez pour un trader. */
const MAX_ACCOUNTS = 50;

/** Message reconnu par l'app : limite de comptes de l'offre Essentiel. */
export const ACCOUNT_LIMIT_MESSAGE =
	"L'offre Essentiel comprend 1 compte actif. Passe à Pro pour des comptes illimités, ou archive ton compte actuel.";

/**
 * En Essentiel, un seul compte actif (non archivé) : vérifié à la création et
 * quand on désarchive un compte. Les comptes archivés restent consultables.
 */
async function assertCanActivateAccount(
	db: Database,
	userId: string,
	plan: Plan,
) {
	if (plan === "pro") return;
	const [active] = await db
		.select({ n: count() })
		.from(tradingAccount)
		.where(
			and(eq(tradingAccount.userId, userId), isNull(tradingAccount.archivedAt)),
		);
	if ((active?.n ?? 0) >= ESSENTIEL_MAX_ACCOUNTS) {
		throw new TRPCError({ code: "FORBIDDEN", message: ACCOUNT_LIMIT_MESSAGE });
	}
}

const accountInput = z.object({
	name: z.string().trim().min(1, "Donne un nom au compte.").max(60),
	kind: z.enum(accountKind.enumValues),
	broker: z.string().trim().max(60).nullable(),
	currency: z.enum(CURRENCIES),
	initialBalance: z.number().finite().min(0).max(1e12),
	/** Règles de la prop firm, pour un challenge ou un compte financé. */
	propRules: propRulesSchema.nullable().default(null),
});

function toRow(input: z.infer<typeof accountInput>) {
	const rules =
		isPropKind(input.kind) && hasPropRules(input.propRules)
			? input.propRules
			: null;
	const usesPct =
		!!rules &&
		[rules.profitTarget, rules.dailyLoss, rules.maxLoss].some(
			(l) => l?.unit === "pct",
		);
	if (usesPct && input.initialBalance <= 0)
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Indique le capital de départ : les règles en % se calculent dessus.",
		});
	return {
		name: input.name,
		kind: input.kind,
		broker: input.broker || null,
		currency: input.currency,
		initialBalance: input.initialBalance.toFixed(2),
		propRules: rules,
	};
}

/** Jour courant (AAAA-MM-JJ) dans le fuseau du trader. */
const todayIn = (tz: string) =>
	new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());

/**
 * Suivi prop firm des comptes actifs qui ont des règles : un compte précis,
 * ou tous ceux d'une devise.
 */
export async function propStatuses(
	db: Database,
	userId: string,
	tz: string,
	filter: { accountId: string } | { currency: string } | null,
) {
	const accounts = await db
		.select({
			id: tradingAccount.id,
			name: tradingAccount.name,
			kind: tradingAccount.kind,
			broker: tradingAccount.broker,
			currency: tradingAccount.currency,
			initialBalance: sql<number>`${tradingAccount.initialBalance}::float8`,
			propRules: tradingAccount.propRules,
		})
		.from(tradingAccount)
		.where(
			and(
				eq(tradingAccount.userId, userId),
				isNull(tradingAccount.archivedAt),
				sql`${tradingAccount.propRules} is not null`,
				filter && "accountId" in filter
					? eq(tradingAccount.id, filter.accountId)
					: undefined,
				filter && "currency" in filter
					? eq(tradingAccount.currency, filter.currency)
					: undefined,
			),
		)
		.orderBy(asc(tradingAccount.createdAt));
	const tracked = accounts.filter(
		(a): a is typeof a & { propRules: PropRules } =>
			isPropKind(a.kind) && hasPropRules(a.propRules),
	);
	if (tracked.length === 0) return [];

	const day = tradeDay(tz);
	const trades = await db
		.select({
			accountId: trade.accountId,
			day: sql<string>`${day}::text`,
			pnl: sql<number>`${trade.pnl}::float8`,
		})
		.from(trade)
		.where(
			and(
				inArray(
					trade.accountId,
					tracked.map((a) => a.id),
				),
				eq(trade.status, "closed"),
				sql`${trade.pnl} is not null`,
			),
		)
		.orderBy(asc(tradeMoment), asc(trade.createdAt));

	const today = todayIn(tz);
	return tracked.map((a) => ({
		accountId: a.id,
		name: a.name,
		kind: a.kind,
		broker: a.broker,
		currency: a.currency,
		initialBalance: a.initialBalance,
		rules: a.propRules,
		...computePropStatus({
			initialBalance: a.initialBalance,
			rules: a.propRules,
			trades: trades.filter((t) => t.accountId === a.id),
			today,
		}),
	}));
}

const byId = z.object({ id: z.uuid() });

const notFound = () =>
	new TRPCError({ code: "NOT_FOUND", message: "Compte introuvable." });

export const accountsRouter = router({
	/** Où en sont les challenges et comptes financés (objectif, pertes max…). */
	prop: proProcedure
		.input(z.object({ tz: timezone, scope: scope.optional() }))
		.query(({ ctx, input }) =>
			propStatuses(ctx.db, ctx.session.user.id, input.tz, input.scope ?? null),
		),

	/** Comptes de l'utilisateur avec leur solde (capital de départ + résultats clôturés). */
	list: paidProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: tradingAccount.id,
				name: tradingAccount.name,
				kind: tradingAccount.kind,
				broker: tradingAccount.broker,
				currency: tradingAccount.currency,
				initialBalance: sql<number>`${tradingAccount.initialBalance}::float8`,
				propRules: tradingAccount.propRules,
				archived: sql<boolean>`${tradingAccount.archivedAt} is not null`,
				tradeCount: sql<number>`count(${trade.id})::int`,
				netPnl: sql<number>`coalesce(sum(${trade.pnl}) filter (where ${trade.status} = 'closed'), 0)::float8`,
			})
			.from(tradingAccount)
			.leftJoin(trade, eq(trade.accountId, tradingAccount.id))
			.where(eq(tradingAccount.userId, ctx.session.user.id))
			.groupBy(tradingAccount.id)
			.orderBy(
				sql`${tradingAccount.archivedAt} is not null`,
				asc(tradingAccount.createdAt),
			);
		return rows.map((r) => ({
			...r,
			netPnl: round2(r.netPnl),
			balance: round2(r.initialBalance + r.netPnl),
		}));
	}),

	create: paidProcedure.input(accountInput).mutation(async ({ ctx, input }) => {
		const userId = ctx.session.user.id;
		const [existing] = await ctx.db
			.select({ n: count() })
			.from(tradingAccount)
			.where(eq(tradingAccount.userId, userId));
		if ((existing?.n ?? 0) >= MAX_ACCOUNTS) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: `Tu as atteint la limite de ${MAX_ACCOUNTS} comptes.`,
			});
		}
		await assertCanActivateAccount(ctx.db, userId, ctx.plan);
		const values = toRow(input);
		// Le suivi prop firm fait partie de Pro : pas de règles en Essentiel.
		if (ctx.plan !== "pro") values.propRules = null;
		const [row] = await ctx.db
			.insert(tradingAccount)
			.values({ userId, ...values })
			.returning({ id: tradingAccount.id });
		return row;
	}),

	update: paidProcedure
		.input(accountInput.extend(byId.shape))
		.mutation(async ({ ctx, input }) => {
			const { propRules, ...values } = toRow(input);
			// En Essentiel, les règles prop firm déjà enregistrées (abonné Pro
			// redescendu) sont gardées telles quelles, sans être modifiables.
			const [row] = await ctx.db
				.update(tradingAccount)
				.set(ctx.plan === "pro" ? { ...values, propRules } : values)
				.where(
					and(
						eq(tradingAccount.id, input.id),
						eq(tradingAccount.userId, ctx.session.user.id),
					),
				)
				.returning({ id: tradingAccount.id });
			if (!row) throw notFound();
			return row;
		}),

	/** Un compte archivé n'est plus proposé à la saisie, mais ses trades restent dans les stats. */
	setArchived: paidProcedure
		.input(byId.extend({ archived: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			if (!input.archived)
				await assertCanActivateAccount(ctx.db, ctx.session.user.id, ctx.plan);
			const [row] = await ctx.db
				.update(tradingAccount)
				.set({ archivedAt: input.archived ? new Date() : null })
				.where(
					and(
						eq(tradingAccount.id, input.id),
						eq(tradingAccount.userId, ctx.session.user.id),
					),
				)
				.returning({ id: tradingAccount.id });
			if (!row) throw notFound();
			return row;
		}),

	/** Supprime le compte et tous ses trades (cascade). */
	remove: paidProcedure.input(byId).mutation(async ({ ctx, input }) => {
		const [row] = await ctx.db
			.delete(tradingAccount)
			.where(
				and(
					eq(tradingAccount.id, input.id),
					eq(tradingAccount.userId, ctx.session.user.id),
				),
			)
			.returning({ id: tradingAccount.id });
		if (!row) throw notFound();
		return row;
	}),
});
