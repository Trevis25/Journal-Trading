import type { Metadata } from "next";
import { Barlow, JetBrains_Mono } from "next/font/google";

import "../index.css";
import Providers from "@/components/providers";
import { site } from "@/lib/site";

/** Police du texte : technique, un peu condensée, façon tableau de bord. */
const brandFont = Barlow({
	variable: "--font-brand",
	subsets: ["latin"],
	weight: ["400", "500", "600", "700", "800"],
	display: "swap",
});

/** Police des chiffres (montants, scores, dates) : à chasse fixe, comme un terminal. */
const numFont = JetBrains_Mono({
	variable: "--font-num",
	subsets: ["latin"],
	display: "swap",
});

export const metadata: Metadata = {
	metadataBase: new URL(site.url),
	title: {
		default: `${site.name} — ${site.promise}`,
		template: `%s · ${site.name}`,
	},
	description: site.description,
	applicationName: site.name,
	openGraph: {
		type: "website",
		locale: "fr_FR",
		siteName: site.name,
		title: site.promise,
		description: site.description,
		url: "/",
	},
	twitter: {
		card: "summary_large_image",
		title: site.promise,
		description: site.description,
	},
	alternates: { canonical: "/" },
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			lang="fr"
			className={`${brandFont.variable} ${numFont.variable}`}
			suppressHydrationWarning
		>
			<body className="antialiased">
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
