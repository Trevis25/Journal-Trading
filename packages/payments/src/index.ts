/**
 * Paiements via Whop (https://docs.whop.com).
 * - Le sandbox (sandbox.whop.com) et la production sont deux mondes séparés :
 *   clés, produits et webhooks différents.
 * - Le lien entre un paiement Whop et notre utilisateur passe par `metadata.userId`,
 *   posé à la création du checkout puis recopié par Whop sur la membership.
 */
import type { Database } from "@journal-trading/db";
import { subscription } from "@journal-trading/db/schema/index";
import { type Whop, WhopClient, WhopEnvironment } from "@whop/sdk";
import { unwrapWebhook } from "@whop/sdk/helpers";

export type PaymentsConfig = {
	WHOP_API_KEY: string;
	WHOP_ENVIRONMENT: "sandbox" | "production";
};

export function createWhop(config: PaymentsConfig) {
	return new WhopClient({
		token: config.WHOP_API_KEY,
		environment:
			config.WHOP_ENVIRONMENT === "production"
				? WhopEnvironment.Production
				: WhopEnvironment.Sandbox,
	});
}

/** Crée une page de paiement Whop pour un plan existant et renvoie son URL. */
export async function createCheckoutUrl(
	whop: WhopClient,
	input: { variantId: string; userId: string; redirectUrl: string },
) {
	const checkout = await whop.checkoutConfigurations.create({
		variant_id: input.variantId,
		redirect_url: input.redirectUrl,
		metadata: { userId: input.userId },
	});
	if (!checkout.purchase_url)
		throw new Error("Whop n'a pas renvoyé d'URL de paiement");
	return checkout.purchase_url;
}

/** Enveloppe commune des webhooks Whop (format Standard Webhooks). */
export type WhopWebhookEvent = {
	id: string;
	type: string;
	timestamp: string;
	data: Record<string, unknown>;
};

/**
 * Vérifie la signature d'un webhook. `rawBody` doit être le corps brut, jamais
 * re-sérialisé. Lève une erreur si la signature est invalide.
 */
export function verifyWhopWebhook(
	rawBody: string,
	headers: Record<string, string>,
	secret: string,
) {
	return unwrapWebhook<WhopWebhookEvent>(rawBody, { headers, key: secret });
}

/**
 * Recopie l'état d'une membership Whop dans la table `subscription`.
 * Appelé par le worker pour `membership.activated` et `membership.updated`.
 * Renvoie null si la membership n'est pas rattachée à un utilisateur (metadata.userId absent).
 */
export async function syncMembership(
	db: Database,
	membership: Whop.Membership,
) {
	const userId = membership.metadata?.userId;
	if (typeof userId !== "string") return null;

	const values = {
		userId,
		whopMembershipId: membership.id,
		whopUserId: membership.user_id,
		whopVariantId: membership.variant_id,
		status: membership.status,
		currentPeriodEnd: membership.current_period_end
			? new Date(membership.current_period_end)
			: null,
		cancelAtPeriodEnd: membership.cancel_at_period_end,
	};

	const [row] = await db
		.insert(subscription)
		.values(values)
		.onConflictDoUpdate({ target: subscription.whopMembershipId, set: values })
		.returning();
	return row ?? null;
}
