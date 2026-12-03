import type { Metadata } from "next";
import { Suspense } from "react";

import { WeeklyReview } from "@/components/app/review";

export const metadata: Metadata = {
	title: "Revue de la semaine",
	robots: { index: false },
};

export default function ReviewPage() {
	return (
		<Suspense>
			<WeeklyReview />
		</Suspense>
	);
}
