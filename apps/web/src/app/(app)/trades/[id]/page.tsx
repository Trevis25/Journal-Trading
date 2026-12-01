import type { Metadata } from "next";

import { TradeForm } from "@/components/app/trade-form";

export const metadata: Metadata = {
	title: "Modifier le trade",
	robots: { index: false },
};

export default async function EditTradePage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <TradeForm tradeId={id} />;
}
