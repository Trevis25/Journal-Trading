import type { Metadata } from "next";

import { Rules } from "@/components/app/rules";

export const metadata: Metadata = {
	title: "Règles",
	robots: { index: false },
};

export default function RulesPage() {
	return <Rules />;
}
