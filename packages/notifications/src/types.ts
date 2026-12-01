/**
 * Catalogue des types de notification et de leurs canaux par défaut.
 * Un utilisateur peut les surcharger via la table notification_preference.
 */
export const NOTIFICATION_TYPES = {
	"billing.payment_succeeded": { inApp: true, email: true },
	"billing.payment_failed": { inApp: true, email: true },
	"billing.subscription_changed": { inApp: true, email: false },
	"ai.weekly_review_ready": { inApp: true, email: true },
	"ai.pattern_alert": { inApp: true, email: false },
	"system.announcement": { inApp: true, email: false },
} as const satisfies Record<string, { inApp: boolean; email: boolean }>;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

/** Canal Postgres LISTEN/NOTIFY utilisé pour le temps réel (SSE). */
export const NOTIFICATION_CHANNEL = "notifications";

export type NotificationSignal = { userId: string; notificationId: string };
