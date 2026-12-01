import {
	ACCESS_GRANTING_STATUSES,
	subscription,
} from "@journal-trading/db/schema/index";
import { createCheckoutUrl } from "@journal-trading/payments";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";

import { protectedProcedure, router } from "../index";

export const billingRouter = router({
	/** Abonnement le plus récent et droit d'accès à l'application. */
	status: protectedProcedure.query(async ({ ctx }) => {
		const [current] = await ctx.db
			.select()
			.from(subscription)
			.where(eq(subscription.userId, ctx.session.user.id))
			.orderBy(desc(subscription.updatedAt))
			.limit(1);
		const hasAccess =
			!!current &&
			(ACCESS_GRANTING_STATUSES as readonly string[]).includes(current.status);
		return { subscription: current ?? null, hasAccess };
	}),

	/** Renvoie l'URL de la page de paiement Whop pour le plan configuré. */
	createCheckout: protectedProcedure.mutation(async ({ ctx }) => {
		const { whop, config } = ctx.services;
		if (!whop || !config.WHOP_PLAN_ID) {
			throw new TRPCError({
				code: "PRECONDITION_FAILED",
				message: "Paiements non configurés (WHOP_API_KEY / WHOP_PLAN_ID)",
			});
		}
		const url = await createCheckoutUrl(whop, {
			variantId: config.WHOP_PLAN_ID,
			userId: ctx.session.user.id,
			redirectUrl: `${config.APP_URL}/dashboard?checkout=success`,
		});
		return { url };
	}),
});
