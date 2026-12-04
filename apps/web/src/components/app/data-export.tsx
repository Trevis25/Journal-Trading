"use client";

import { cn } from "@journal-trading/ui/lib/utils";
import { Archive, Check, Download, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

import { downloadBackup, downloadTradesCsv } from "@/lib/export";

import { buttonPrimary, buttonSecondary, card, PageHeader } from "./ui";

/**
 * Bouton de téléchargement : après le clic, il indique que le fichier arrive
 * et reste inactif quelques secondes (pas de double téléchargement).
 */
export function DownloadButton({
	onDownload,
	className,
	children,
	title,
}: {
	onDownload: () => void;
	className: string;
	children: ReactNode;
	title?: string;
}) {
	const [started, setStarted] = useState(false);
	useEffect(() => {
		if (!started) return;
		const t = setTimeout(() => setStarted(false), 5000);
		return () => clearTimeout(t);
	}, [started]);

	return (
		<button
			type="button"
			title={title}
			disabled={started}
			onClick={() => {
				setStarted(true);
				onDownload();
			}}
			className={className}
		>
			{started ? (
				<>
					<Check className="size-4" />
					Téléchargement lancé
				</>
			) : (
				children
			)}
		</button>
	);
}

function Contents({ items }: { items: string[] }) {
	return (
		<ul className="mt-4 space-y-2 text-sm">
			{items.map((item) => (
				<li key={item} className="flex gap-2">
					<Check className="text-primary mt-0.5 size-4 shrink-0" />
					{item}
				</li>
			))}
		</ul>
	);
}

/** Page « Mes données » : CSV des trades et sauvegarde complète. */
export function DataExport() {
	return (
		<div className="max-w-4xl">
			<PageHeader
				title="Mes données"
				description="Tes trades et ton journal t'appartiennent : télécharge-les quand tu veux."
			/>

			<div className="grid gap-4 md:grid-cols-2">
				<section className={cn(card, "flex flex-col p-5 sm:p-6")}>
					<div className="bg-primary/12 text-primary flex size-10 items-center justify-center rounded-lg">
						<FileSpreadsheet className="size-5" />
					</div>
					<h2 className="mt-4 text-lg font-bold">Mes trades en CSV</h2>
					<p className="text-muted-foreground mt-1 text-sm">
						Un trade par ligne, à ouvrir dans Excel, LibreOffice ou Google
						Sheets.
					</p>
					<Contents
						items={[
							"Prix, frais et résultat net",
							"Check-in émotionnel, score et erreurs",
							"Stratégie, règles respectées et notes",
							"Se réimporte tel quel dans le journal",
						]}
					/>
					<div className="mt-auto pt-6">
						<DownloadButton
							onDownload={() => downloadTradesCsv()}
							className={cn(buttonSecondary, "w-full")}
						>
							<Download className="size-4" />
							Télécharger le CSV
						</DownloadButton>
					</div>
				</section>

				<section className={cn(card, "flex flex-col p-5 sm:p-6")}>
					<div className="bg-primary/12 text-primary flex size-10 items-center justify-center rounded-lg">
						<Archive className="size-5" />
					</div>
					<h2 className="mt-4 text-lg font-bold">Sauvegarde complète</h2>
					<p className="text-muted-foreground mt-1 text-sm">
						Tout ton journal dans une archive ZIP, à garder en lieu sûr.
					</p>
					<Contents
						items={[
							"Comptes, stratégies et règles",
							"Tous tes trades, avec leurs captures d'écran",
							"Journal du jour et revues de la semaine",
							"Un fichier JSON lisible par un programme",
						]}
					/>
					<div className="mt-auto pt-6">
						<DownloadButton
							onDownload={downloadBackup}
							className={cn(buttonPrimary, "w-full")}
						>
							<Download className="size-4" />
							Télécharger la sauvegarde
						</DownloadButton>
					</div>
				</section>
			</div>

			<ul className="text-muted-foreground mt-6 space-y-1.5 text-sm">
				<li>
					Pour n'exporter qu'une partie de tes trades, filtre la liste sur la
					page{" "}
					<Link href="/trades" className="text-foreground underline">
						Trades
					</Link>
					, puis clique sur « Exporter ».
				</li>
				<li>Les heures sont celles de ton fuseau horaire.</li>
				<li>
					Si ton abonnement prend fin, tu peux toujours récupérer tes données
					depuis la page d'abonnement.
				</li>
			</ul>
		</div>
	);
}
