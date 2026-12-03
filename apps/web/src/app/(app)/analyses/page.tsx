import type { Metadata } from "next";

import { Analyses } from "@/components/app/analyses";

export const metadata: Metadata = {
	title: "Analyses",
	robots: { index: false },
};

export default function AnalysesPage() {
	return <Analyses />;
}
