"use client";

import { useQuery } from "@tanstack/react-query";

import type { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/utils/trpc";

export default function Dashboard({
	session,
}: {
	session: typeof authClient.$Infer.Session;
}) {
	const trpc = useTRPC();
	const billing = useQuery(trpc.billing.status.queryOptions());
	const unread = useQuery(trpc.notifications.unreadCount.queryOptions());

	return (
		<>
			<p>Connecté : {session.user.email}</p>
			<p>
				Abonnement actif :{" "}
				{billing.data ? (billing.data.hasAccess ? "oui" : "non") : "…"}
			</p>
			<p>Notifications non lues : {unread.data ?? "…"}</p>
		</>
	);
}
