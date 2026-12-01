import type { Metadata } from "next";
import { Suspense } from "react";

import { Journal } from "@/components/app/journal";

export const metadata: Metadata = {
	title: "Journal du jour",
	robots: { index: false },
};

export default function JournalPage() {
	return (
		<Suspense>
			<Journal />
		</Suspense>
	);
}
