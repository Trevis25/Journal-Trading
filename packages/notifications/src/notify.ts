import type { Database } from "@journal-trading/db";
import {
	notification,
	notificationPreference,
	user,
} from "@journal-trading/db/schema/index";
import type { Enqueue } from "@journal-trading/jobs";
import { and, eq, sql } from "drizzle-orm";

import {
	NOTIFICATION_CHANNEL,
	NOTIFICATION_TYPES,
	type NotificationSignal,
	type NotificationType,
} from "./types";

export type NotifyInput = {
	userId: string;
	type: NotificationType;
	title: string;
	body?: string;
	link?: string;
	data?: Record<string, unknown>;
};

/**
 * Point d'entrée unique pour notifier un utilisateur :
 * 1. enregistre la notification in-app en base ;
 * 2. signale le nouvel élément via pg_notify (relayé en SSE par le serveur) ;
 * 3. enfile un e-mail si l'utilisateur ne l'a pas désactivé pour ce type.
 */
export async function notify(
	deps: { db: Database; enqueue?: Enqueue },
	input: NotifyInput,
) {
	const { db, enqueue } = deps;
	const defaults = NOTIFICATION_TYPES[input.type];

	const [pref] = await db
		.select()
		.from(notificationPreference)
		.where(
			and(
				eq(notificationPreference.userId, input.userId),
				eq(notificationPreference.type, input.type),
			),
		)
		.limit(1);
	const wantsInApp = pref?.inApp ?? defaults.inApp;
	const wantsEmail = pref?.email ?? defaults.email;

	let notificationId: string | null = null;
	if (wantsInApp) {
		const [row] = await db
			.insert(notification)
			.values({
				userId: input.userId,
				type: input.type,
				title: input.title,
				body: input.body,
				link: input.link,
				data: input.data ?? {},
			})
			.returning({ id: notification.id });
		notificationId = row?.id ?? null;

		if (notificationId) {
			const signal: NotificationSignal = {
				userId: input.userId,
				notificationId,
			};
			await db.execute(
				sql`select pg_notify(${NOTIFICATION_CHANNEL}, ${JSON.stringify(signal)})`,
			);
		}
	}

	if (wantsEmail && enqueue) {
		const [recipient] = await db
			.select({ email: user.email })
			.from(user)
			.where(eq(user.id, input.userId))
			.limit(1);
		if (recipient) {
			await enqueue("send-email", {
				to: recipient.email,
				subject: input.title,
				text: [input.body, input.link].filter(Boolean).join("\n\n"),
			});
		}
	}

	return { notificationId };
}
