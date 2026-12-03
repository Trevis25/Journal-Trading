import type { Metadata } from "next";

import { Strategies } from "@/components/app/strategies";

export const metadata: Metadata = {
	title: "Stratégies",
	robots: { index: false },
};

export default function StrategiesPage() {
	return <Strategies />;
}
