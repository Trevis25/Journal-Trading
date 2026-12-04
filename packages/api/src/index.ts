import { initTRPC, TRPCError } from "@trpc/server";

import { getPlan } from "./access";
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

/**
 * Réservé aux abonnés : exige un abonnement Whop actif (ou en essai).
 * Donne l'offre (`ctx.plan`) aux procédures, pour ce qui change selon l'offre.
 */
export const paidProcedure = protectedProcedure.use(async ({ ctx, next }) => {
	const plan = await getPlan(ctx.db, ctx.session.user.id);
	if (!plan) {
		throw new TRPCError({ code: "FORBIDDEN", message: "Abonnement requis" });
	}
	return next({ ctx: { ...ctx, plan } });
});

/** Message d'erreur reconnu par l'app pour proposer de passer à Pro. */
export const PRO_REQUIRED = "Réservé à l'offre Pro";

/** Réservé à l'offre Pro : analyses, règles et alertes, prop firm, revue de la semaine. */
export const proProcedure = paidProcedure.use(({ ctx, next }) => {
	if (ctx.plan !== "pro") {
		throw new TRPCError({ code: "FORBIDDEN", message: PRO_REQUIRED });
	}
	return next();
});
