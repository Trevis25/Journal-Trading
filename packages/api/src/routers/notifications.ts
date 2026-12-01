import { notification } from "@journal-trading/db/schema/index";
import { and, count, desc, eq, isNull, lt } from "drizzle-orm";
import { z } from "zod";

import { protectedProcedure, router } from "../index";

export const notificationsRouter = router({
	list: protectedProcedure
		.input(
			z.object({
				limit: z.number().int().min(1).max(50).default(20),
				/** created_at du dernier élément reçu, pour la pagination. */
				before: z.date().optional(),
			}),
		)
		.query(({ ctx, input }) =>
			ctx.db
				.select()
				.from(notification)
				.where(
					and(
						eq(notification.userId, ctx.session.user.id),
						input.before ? lt(notification.createdAt, input.before) : undefined,
					),
				)
				.orderBy(desc(notification.createdAt))
				.limit(input.limit),
		),

	unreadCount: protectedProcedure.query(async ({ ctx }) => {
		const [row] = await ctx.db
			.select({ value: count() })
			.from(notification)
			.where(
				and(
					eq(notification.userId, ctx.session.user.id),
					isNull(notification.readAt),
				),
			);
		return row?.value ?? 0;
	}),

	markRead: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.update(notification)
				.set({ readAt: new Date() })
				.where(
					and(
						eq(notification.id, input.id),
						eq(notification.userId, ctx.session.user.id),
					),
				);
		}),

	markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
		await ctx.db
			.update(notification)
			.set({ readAt: new Date() })
			.where(
				and(
					eq(notification.userId, ctx.session.user.id),
					isNull(notification.readAt),
				),
			);
	}),
});
