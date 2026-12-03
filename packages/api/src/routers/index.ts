import { protectedProcedure, publicProcedure, router } from "../index";
import { accountsRouter } from "./accounts";
import { analyticsRouter } from "./analytics";
import { billingRouter } from "./billing";
import { coachRouter } from "./coach";
import { importsRouter } from "./imports";
import { journalRouter } from "./journal";
import { notificationsRouter } from "./notifications";
import { onboardingRouter } from "./onboarding";
import { reviewRouter } from "./review";
import { rulesRouter } from "./rules";
import { setupsRouter } from "./setups";
import { statsRouter } from "./stats";
import { tradesRouter } from "./trades";

export const appRouter = router({
	healthCheck: publicProcedure.query(() => {
		return "OK";
	}),
	me: protectedProcedure.query(({ ctx }) => ctx.session.user),
	analytics: analyticsRouter,
	billing: billingRouter,
	coach: coachRouter,
	notifications: notificationsRouter,
	onboarding: onboardingRouter,
	accounts: accountsRouter,
	trades: tradesRouter,
	stats: statsRouter,
	journal: journalRouter,
	imports: importsRouter,
	rules: rulesRouter,
	setups: setupsRouter,
	review: reviewRouter,
});
export type AppRouter = typeof appRouter;
