import type { Metadata } from "next";
import { Suspense } from "react";

import { Importer } from "@/components/app/importer";

export const metadata: Metadata = {
	title: "Importer des trades",
	robots: { index: false },
};

export default function ImportPage() {
	return (
		<Suspense>
			<Importer />
		</Suspense>
	);
}
