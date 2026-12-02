import type { Metadata } from "next";

import AuthForm from "@/components/auth-form";

export const metadata: Metadata = {
	title: "Créer mon compte",
	robots: { index: false },
};

export default async function LoginPage({
	searchParams,
}: {
	searchParams: Promise<{ mode?: string; error?: string }>;
}) {
	const { mode, error } = await searchParams;
	return (
		<AuthForm
			initialMode={mode === "signin" ? "signin" : "signup"}
			googleError={error}
		/>
	);
}
