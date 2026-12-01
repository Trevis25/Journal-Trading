import type { Metadata } from "next";

import { TradeForm } from "@/components/app/trade-form";

export const metadata: Metadata = {
	title: "Nouveau trade",
	robots: { index: false },
};

export default function NewTradePage() {
	return <TradeForm />;
}
