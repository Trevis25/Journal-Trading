/** Mise en page commune des pages légales. */
export function LegalPage({
	title,
	updatedAt,
	children,
}: {
	title: string;
	updatedAt: string;
	children: React.ReactNode;
}) {
	return (
		<article className="mx-auto max-w-3xl px-4 pt-28 pb-20 sm:px-6">
			<h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
				{title}
			</h1>
			<p className="text-muted-foreground mt-2 text-sm">
				Dernière mise à jour : {updatedAt}
			</p>
			<p className="border-primary/20 bg-primary/5 mt-6 rounded-2xl border p-4 text-sm">
				Document provisoire : les mentions entre crochets sont à compléter, et
				le texte doit être relu par un professionnel avant le lancement
				commercial.
			</p>
			<div className="text-foreground/90 [&_h2]:text-foreground mt-10 space-y-8 text-[15px] leading-relaxed [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
				{children}
			</div>
		</article>
	);
}
