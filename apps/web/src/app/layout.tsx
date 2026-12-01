import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import "../index.css";
import Providers from "@/components/providers";
import { site } from "@/lib/site";

/** Police unique du site (règle : une seule police). */
const brandFont = Plus_Jakarta_Sans({
	variable: "--font-brand",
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
		<html lang="fr" className={brandFont.variable} suppressHydrationWarning>
			<body className="antialiased">
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
