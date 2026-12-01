import type { Metadata } from "next";

import { Emotions } from "@/components/app/emotions";

export const metadata: Metadata = {
	title: "Coût des émotions",
	robots: { index: false },
};

export default function EmotionsPage() {
	return <Emotions />;
}
