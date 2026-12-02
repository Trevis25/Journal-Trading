import { traderProfile } from "@journal-trading/db/schema/index";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getAccess } from "../access";
import { recordEvent } from "../analytics";
import { protectedProcedure, router } from "../index";

export const MARKETS = [
	"forex",
	"indices",
	"crypto",
	"stocks",
	"commodities",
] as const;
export const STYLES = ["scalping", "day_trading", "swing"] as const;
export const STRUGGLES = [
	"revenge",
	"fomo",
	"cut_winners",
	"hold_losers",
	"overtrading",
	"no_plan",
] as const;
export const LOSS_RANGES = [
	"lt_200",
	"200_1000",
	"1000_5000",
	"gt_5000",
] as const;

const answers = z.object({
	markets: z.array(z.enum(MARKETS)).min(1).max(MARKETS.length),
	style: z.enum(STYLES),
	struggles: z.array(z.enum(STRUGGLES)).min(1).max(2),
	badMonthLoss: z.enum(LOSS_RANGES),
});

export const onboardingRouter = router({
	/** Où en est l'utilisateur dans le parcours : onboarding → aperçu → paywall → app. */
	state: protectedProcedure.query(async ({ ctx }) => {
		const userId = ctx.session.user.id;
		const [profile] = await ctx.db
			.select()
			.from(traderProfile)
			.where(eq(traderProfile.userId, userId));
		const { hasAccess } = await getAccess(ctx.db, userId);
		return {
			profile: profile ?? null,
			onboardingDone: !!profile?.completedAt,
			hasAccess,
		};
	}),

	/** Enregistre les réponses telles quelles (coût ≈ 0, aucun appel IA avant paiement). */
	save: protectedProcedure.input(answers).mutation(async ({ ctx, input }) => {
		const values = { ...input, completedAt: new Date() };
		await ctx.db
			.insert(traderProfile)
			.values({ userId: ctx.session.user.id, ...values })
			.onConflictDoUpdate({ target: traderProfile.userId, set: values });
		await recordEvent(ctx.db, {
			name: "onboarding_done",
			userId: ctx.session.user.id,
			props: { style: input.style, struggles: input.struggles.join(",") },
		});
		return { ok: true };
	}),
});
