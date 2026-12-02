import type { Metadata } from "next";

import { FunnelDashboard } from "@/components/admin/funnel-dashboard";

export const metadata: Metadata = { title: "Suivi des inscriptions" };

export default function SuiviPage() {
	return <FunnelDashboard />;
}
