import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import type { Database } from "@journal-trading/db";
import { funnelEvent } from "@journal-trading/db/schema/analytics";
import * as schema from "@journal-trading/db/schema/auth";
import { betterAuth } from "better-auth";

export type AuthConfig = {
	BETTER_AUTH_URL: string;
	BETTER_AUTH_SECRET: string;
	CORS_ORIGIN: string;
	/** Connexion Google : activée seulement si les deux valeurs sont fournies. */
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
};

export type AuthEmails = {
	/** Envoie le lien « choisir un nouveau mot de passe » (valable 1 heure). */
	sendResetPassword?: (data: {
		email: string;
		name: string;
		url: string;
	}) => Promise<void>;
};

export function createAuth(
	env: AuthConfig,
	database: Database,
	desktopOrigins: readonly string[] = [],
	emails: AuthEmails = {},
) {
	return betterAuth({
		database: drizzleAdapter(database, {
			provider: "pg",
			schema,
		}),
		trustedOrigins: [env.CORS_ORIGIN, ...desktopOrigins],
		emailAndPassword: {
			enabled: true,
			sendResetPassword: emails.sendResetPassword
				? async ({ user, url }) => {
						// Sans attendre l'envoi : la réponse met le même temps que
						// l'adresse existe ou non (on ne révèle pas qui a un compte).
						void emails.sendResetPassword?.({
							email: user.email,
							name: user.name,
							url,
						});
					}
				: undefined,
			resetPasswordTokenExpiresIn: 60 * 60,
			// Nouveau mot de passe : les autres appareils connectés sont déconnectés.
			revokeSessionsOnPasswordReset: true,
		},
		socialProviders:
			env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
				? {
						google: {
							clientId: env.GOOGLE_CLIENT_ID,
							clientSecret: env.GOOGLE_CLIENT_SECRET,
							// Toujours proposer le choix du compte : sans ça, Google reprend
							// d'office le dernier compte utilisé et on ne peut plus en changer.
							prompt: "select_account",
						},
					}
				: {},
		databaseHooks: {
			user: {
				create: {
					// Suivi des inscriptions : étape « inscription » de l'entonnoir.
					after: async (user, context) => {
						try {
							const ua = context?.headers?.get("user-agent") ?? "";
							await database.insert(funnelEvent).values({
								name: "signup",
								userId: user.id,
								path: context?.path ?? null,
								device: /mobi|android|iphone|ipad|ipod/i.test(ua)
									? "mobile"
									: "desktop",
								props: {
									method: context?.path?.includes("callback")
										? "google"
										: "email",
								},
							});
						} catch (error) {
							console.error("[suivi] inscription non enregistrée", error);
						}
					},
				},
			},
		},
		secret: env.BETTER_AUTH_SECRET,
		baseURL: env.BETTER_AUTH_URL,
		advanced: {
			defaultCookieAttributes: {
				sameSite: "none",
				secure: true,
				httpOnly: true,
			},
		},
		plugins: [],
	});
}

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
