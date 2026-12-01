import type { Metadata } from "next";
import { Suspense } from "react";

import { TradeList } from "@/components/app/trade-list";

export const metadata: Metadata = {
	title: "Trades",
	robots: { index: false },
};

export default function TradesPage() {
	return (
		<Suspense>
			<TradeList />
		</Suspense>
	);
}
