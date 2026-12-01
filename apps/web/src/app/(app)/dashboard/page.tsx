import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { authClient } from "@/lib/auth-client";

import Dashboard from "./dashboard";

export const metadata: Metadata = {
	title: "Tableau de bord",
	robots: { index: false },
};

export default async function DashboardPage() {
	const session = await authClient.getSession({
		fetchOptions: {
			headers: await headers(),
			throw: true,
		},
	});

	if (!session?.user) {
		redirect("/login");
	}

	return (
		<div className="space-y-2">
			<h1 className="text-2xl font-bold tracking-tight">Tableau de bord</h1>
			<Dashboard session={session} />
		</div>
	);
}
