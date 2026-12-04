import type { Metadata } from "next";

import { DataExport } from "@/components/app/data-export";

export const metadata: Metadata = {
	title: "Mes données",
	robots: { index: false },
};

export default function DonneesPage() {
	return <DataExport />;
}
