import {
	createCoachTools,
	runCoachTurn,
	startCoachSession,
} from "@journal-trading/ai";
import { aiConversation, aiMessage } from "@journal-trading/db/schema/index";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { paidProcedure, router } from "../index";

export const coachRouter = router({
	conversations: paidProcedure.query(({ ctx }) =>
		ctx.db
			.select()
			.from(aiConversation)
			.where(eq(aiConversation.userId, ctx.session.user.id))
			.orderBy(desc(aiConversation.lastMessageAt))
			.limit(50),
	),

	messages: paidProcedure
		.input(z.object({ conversationId: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const [conversation] = await ctx.db
				.select({ id: aiConversation.id })
				.from(aiConversation)
				.where(
					and(
						eq(aiConversation.id, input.conversationId),
						eq(aiConversation.userId, ctx.session.user.id),
					),
				);
			if (!conversation) throw new TRPCError({ code: "NOT_FOUND" });
			return ctx.db
				.select()
				.from(aiMessage)
				.where(eq(aiMessage.conversationId, conversation.id))
				.orderBy(asc(aiMessage.createdAt));
		}),

	/**
	 * Envoie un message au coach et attend la réponse complète.
	 * TODO : version en streaming (SSE) pour afficher la réponse au fil de l'eau.
	 */
	send: paidProcedure
		.input(
			z.object({
				conversationId: z.uuid().optional(),
				message: z.string().min(1).max(8000),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { openai, config } = ctx.services;
			if (!openai) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "OPENAI_API_KEY non configurée",
				});
			}
			const userId = ctx.session.user.id;
			const tools = createCoachTools({ db: ctx.db, userId });

			let conversation = input.conversationId
				? (
						await ctx.db
							.select()
							.from(aiConversation)
							.where(
								and(
									eq(aiConversation.id, input.conversationId),
									eq(aiConversation.userId, userId),
								),
							)
					)[0]
				: undefined;
			if (input.conversationId && !conversation)
				throw new TRPCError({ code: "NOT_FOUND" });

			if (!conversation?.openaiSessionId) {
				const sessionId = await startCoachSession(openai, {
					model: config.OPENAI_MODEL,
					tools,
					userId,
				});
				[conversation] = conversation
					? await ctx.db
							.update(aiConversation)
							.set({ openaiSessionId: sessionId })
							.where(eq(aiConversation.id, conversation.id))
							.returning()
					: await ctx.db
							.insert(aiConversation)
							.values({
								userId,
								openaiSessionId: sessionId,
								title: input.message.slice(0, 80),
							})
							.returning();
			}
			if (!conversation?.openaiSessionId)
				throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

			await ctx.db.insert(aiMessage).values({
				conversationId: conversation.id,
				role: "user",
				content: input.message,
			});

			const turn = runCoachTurn(openai, {
				sessionId: conversation.openaiSessionId,
				message: input.message,
				tools,
			});
			const result = await turn.finalResult();
			const answer = result.output_text;

			await ctx.db.insert(aiMessage).values({
				conversationId: conversation.id,
				role: "assistant",
				content: answer,
			});
			await ctx.db
				.update(aiConversation)
				.set({ lastMessageAt: new Date() })
				.where(eq(aiConversation.id, conversation.id));

			return { conversationId: conversation.id, answer };
		}),
});
