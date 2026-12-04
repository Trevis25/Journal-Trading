import {
	offer,
	offerPrice,
	subscription,
} from "@journal-trading/db/schema/index";
import { createCheckoutUrl } from "@journal-trading/payments";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { DEV_VARIANTS, getAccess } from "../access";
import { recordEvent } from "../analytics";
import { protectedProcedure, publicProcedure, router } from "../index";

export const billingRouter = router({
	/** Abonnement le plus récent et droit d'accès à l'application. */
	status: protectedProcedure.query(({ ctx }) =>
		getAccess(ctx.db, ctx.session.user.id),
	),

	/** Offres actives du paywall, avec leurs prix mensuel et annuel. */
	offers: publicProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				offer,
				price: {
					id: offerPrice.id,
					interval: offerPrice.interval,
					amountCents: offerPrice.amountCents,
					currency: offerPrice.currency,
					purchasable: offerPrice.whopPlanId,
				},
			})
			.from(offer)
			.innerJoin(
				offerPrice,
				and(eq(offerPrice.offerId, offer.id), eq(offerPrice.active, true)),
			)
			.where(eq(offer.active, true))
			.orderBy(asc(offer.sortOrder));

		const byOffer = new Map<
			string,
			(typeof rows)[number]["offer"] & {
				prices: {
					id: string;
					interval: "month" | "year";
					amountCents: number;
					currency: string;
					purchasable: boolean;
				}[];
			}
		>();
		for (const { offer: o, price } of rows) {
			const entry = byOffer.get(o.id) ?? { ...o, prices: [] };
			// On n'expose pas l'identifiant du plan Whop, seulement s'il est achetable.
			entry.prices.push({ ...price, purchasable: !!price.purchasable });
			byOffer.set(o.id, entry);
		}
		return [...byOffer.values()];
	}),

	/** Crée une page de paiement Whop pour le prix choisi et renvoie son URL. */
	createCheckout: protectedProcedure
		.input(z.object({ priceId: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const { whop, config } = ctx.services;
			const [price] = await ctx.db
				.select({ whopPlanId: offerPrice.whopPlanId })
				.from(offerPrice)
				.where(
					and(eq(offerPrice.id, input.priceId), eq(offerPrice.active, true)),
				);
			if (!price) throw new TRPCError({ code: "NOT_FOUND" });
			if (!whop || !price.whopPlanId) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "Le paiement n'est pas encore activé pour cette offre.",
				});
			}
			const url = await createCheckoutUrl(whop, {
				variantId: price.whopPlanId,
				userId: ctx.session.user.id,
				redirectUrl: `${config.APP_URL}/dashboard?checkout=success`,
			});
			await recordEvent(ctx.db, {
				name: "checkout_started",
				userId: ctx.session.user.id,
				props: { priceId: input.priceId },
			});
			return { url };
		}),

	/**
	 * DÉVELOPPEMENT UNIQUEMENT : donne un accès payant fictif pour tester l'app
	 * sans passer par Whop. Refusé hors de NODE_ENV=development.
	 */
	devGrantAccess: protectedProcedure
		.input(z.object({ plan: z.enum(["essentiel", "pro"]).default("pro") }))
		.mutation(async ({ ctx, input }) => {
			if (!ctx.services.config.IS_DEV) {
				throw new TRPCError({ code: "FORBIDDEN" });
			}
			const userId = ctx.session.user.id;
			const whopVariantId = DEV_VARIANTS[input.plan];
			await ctx.db
				.insert(subscription)
				.values({
					userId,
					whopMembershipId: `dev_${userId}`,
					whopVariantId,
					status: "active",
				})
				.onConflictDoUpdate({
					target: subscription.whopMembershipId,
					set: { status: "active", whopVariantId },
				});
			// Marqué « dev » : exclu des abonnés dans les statistiques.
			await recordEvent(ctx.db, {
				name: "subscription_active",
				userId,
				props: { dev: true },
			});
			return { ok: true };
		}),
});
