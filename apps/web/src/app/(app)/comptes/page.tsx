import type { Metadata } from "next";
import { Suspense } from "react";

import { AccountsManager } from "@/components/app/accounts";

export const metadata: Metadata = {
	title: "Comptes",
	robots: { index: false },
};

export default function AccountsPage() {
	return (
		<Suspense>
			<AccountsManager />
		</Suspense>
	);
}
