import { z } from "zod";

import { funnelOverview, funnelPeople, funnelTimeline } from "../analytics";
import { adminProcedure, protectedProcedure, router } from "../index";

const rangeInput = z.object({
	days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]),
	tz: z.string().max(60).default("Europe/Paris"),
});

const toRange = (input: z.infer<typeof rangeInput>, admins: string[]) => {
	const to = new Date();
	const from = new Date(to.getTime() - input.days * 86_400_000);
	return { from, to, tz: input.tz, admins };
};

/** Page de suivi des inscriptions : réservée aux comptes de ADMIN_EMAILS. */
export const analyticsRouter = router({
	isAdmin: protectedProcedure.query(({ ctx }) =>
		ctx.services.config.ADMIN_EMAILS.includes(
			ctx.session.user.email.toLowerCase(),
		),
	),

	overview: adminProcedure
		.input(rangeInput)
		.query(({ ctx, input }) =>
			funnelOverview(ctx.db, toRange(input, ctx.services.config.ADMIN_EMAILS)),
		),

	people: adminProcedure
		.input(rangeInput)
		.query(({ ctx, input }) =>
			funnelPeople(ctx.db, toRange(input, ctx.services.config.ADMIN_EMAILS)),
		),

	timeline: adminProcedure
		.input(z.object({ userId: z.string().min(1).max(100) }))
		.query(({ ctx, input }) => funnelTimeline(ctx.db, input.userId)),
});
