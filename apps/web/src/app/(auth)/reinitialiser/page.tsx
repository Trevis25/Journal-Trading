import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/password-reset";

export const metadata: Metadata = {
	title: "Nouveau mot de passe",
	robots: { index: false },
};

/** Arrivée depuis le lien de l'e-mail : ?token=… (ou ?error=INVALID_TOKEN s'il a expiré). */
export default async function ReinitialiserPage({
	searchParams,
}: {
	searchParams: Promise<{ token?: string; error?: string }>;
}) {
	const { token, error } = await searchParams;
	return <ResetPasswordForm token={error ? undefined : token} />;
}
