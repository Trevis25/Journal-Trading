import {
	ACCESS_GRANTING_STATUSES,
	subscription,
} from "@journal-trading/db/schema/index";
import { initTRPC, TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";

import type { Context } from "./context";

export const t = initTRPC.context<Context>().create();

export const router = t.router;

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
	if (!ctx.session) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Authentication required",
			cause: "No session",
		});
	}
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
		},
	});
});

/** Réservé aux comptes listés dans ADMIN_EMAILS (page de suivi). */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
	const email = ctx.session.user.email.toLowerCase();
	if (!ctx.services.config.ADMIN_EMAILS.includes(email)) {
		throw new TRPCError({ code: "FORBIDDEN", message: "Accès réservé" });
	}
	return next();
});

/** Réservé aux abonnés : exige un abonnement Whop actif (ou en essai). */
export const paidProcedure = protectedProcedure.use(async ({ ctx, next }) => {
	const [active] = await ctx.db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, ctx.session.user.id),
				inArray(subscription.status, [...ACCESS_GRANTING_STATUSES]),
			),
		)
		.limit(1);
	if (!active) {
		throw new TRPCError({ code: "FORBIDDEN", message: "Abonnement requis" });
	}
	return next();
});
