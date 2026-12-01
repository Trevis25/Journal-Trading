import { protectedProcedure, publicProcedure, router } from "../index";
import { billingRouter } from "./billing";
import { coachRouter } from "./coach";
import { notificationsRouter } from "./notifications";
import { onboardingRouter } from "./onboarding";

export const appRouter = router({
	healthCheck: publicProcedure.query(() => {
		return "OK";
	}),
	me: protectedProcedure.query(({ ctx }) => ctx.session.user),
	billing: billingRouter,
	coach: coachRouter,
	notifications: notificationsRouter,
	onboarding: onboardingRouter,
	// À venir : trades, accounts, setups, journal, checkins, insights…
});
export type AppRouter = typeof appRouter;
