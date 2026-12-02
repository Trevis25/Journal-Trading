import type { Database } from "@journal-trading/db";
import { funnelEvent, webhookEvent } from "@journal-trading/db/schema/index";
import type { Enqueue } from "@journal-trading/jobs";
import { notify } from "@journal-trading/notifications";
import {
	syncMembership,
	type WhopWebhookEvent,
} from "@journal-trading/payments";
import type { Whop } from "@whop/sdk";
import { eq } from "drizzle-orm";

/**
 * Traite un webhook Whop déjà vérifié et stocké par le serveur.
 * Événements utiles (https://docs.whop.com/developer/guides/webhooks) :
 * - membership.activated : achat initial ou renouvellement
 * - membership.updated   : tout changement, y compris désactivation (pas d'événement "deactivated")
 * - payment.succeeded / payment.failed
 */
export async function processWhopWebhook(
	deps: { db: Database; enqueue: Enqueue },
	eventId: string,
) {
	const { db } = deps;
	const [row] = await db
		.select()
		.from(webhookEvent)
		.where(eq(webhookEvent.id, eventId));
	if (!row || row.processedAt) return;

	const event = row.payload as WhopWebhookEvent;
	try {
		switch (event.type) {
			case "membership.activated":
			case "membership.updated": {
				const sub = await syncMembership(
					db,
					event.data as unknown as Whop.Membership,
				);
				if (sub) {
					// Suivi des inscriptions : dernière étape de l'entonnoir.
					if (
						event.type === "membership.activated" &&
						(sub.status === "active" || sub.status === "trialing")
					)
						await db.insert(funnelEvent).values({
							name: "subscription_active",
							userId: sub.userId,
							props: { status: sub.status },
						});
					await notify(deps, {
						userId: sub.userId,
						type: "billing.subscription_changed",
						title: `Abonnement : ${sub.status}`,
					});
				}
				break;
			}
			case "payment.succeeded":
			case "payment.failed": {
				const userId = (
					event.data.metadata as Record<string, unknown> | undefined
				)?.userId;
				if (typeof userId === "string") {
					const ok = event.type === "payment.succeeded";
					await notify(deps, {
						userId,
						type: ok ? "billing.payment_succeeded" : "billing.payment_failed",
						title: ok ? "Paiement reçu, merci !" : "Le paiement a échoué",
					});
				}
				break;
			}
			default:
				break;
		}
		await db
			.update(webhookEvent)
			.set({ processedAt: new Date(), error: null })
			.where(eq(webhookEvent.id, eventId));
	} catch (error) {
		await db
			.update(webhookEvent)
			.set({ error: error instanceof Error ? error.message : String(error) })
			.where(eq(webhookEvent.id, eventId));
		throw error; // pg-boss réessaiera le job
	}
}
