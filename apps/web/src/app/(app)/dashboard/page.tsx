import type { Metadata } from "next";

import { Dashboard } from "@/components/app/dashboard/dashboard";

export const metadata: Metadata = {
	title: "Tableau de bord",
	robots: { index: false },
};

export default function DashboardPage() {
	return <Dashboard />;
}
