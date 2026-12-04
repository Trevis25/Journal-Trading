/**
 * Téléchargements de l'export (servis par le serveur, voir
 * apps/server/src/routes/export.ts) : CSV des trades et sauvegarde complète.
 */
import { browserTimezone } from "./trading";

const SERVER = (process.env.NEXT_PUBLIC_SERVER_URL ?? "").replace(/\/$/, "");

/** Filtres de la liste des trades (mêmes noms que trades.list). */
export type ExportFilters = {
	accountId?: string;
	result?: string;
	side?: string;
	emotion?: string;
	score?: string;
	mistake?: string;
	setupId?: string;
	symbol?: string;
	from?: string;
	to?: string;
};

function url(path: string, params: Record<string, string | undefined>) {
	const query = new URLSearchParams({ tz: browserTimezone() });
	for (const [key, value] of Object.entries(params))
		if (value) query.set(key, value);
	return `${SERVER}/api/export/${path}?${query}`;
}

/**
 * Lance le téléchargement. Le serveur répond en pièce jointe : la page reste
 * affichée. Le fuseau est lu au clic (il n'est pas connu au rendu serveur).
 */
export function downloadTradesCsv(filters: ExportFilters = {}) {
	window.location.assign(url("trades.csv", filters));
}

export function downloadBackup() {
	window.location.assign(url("sauvegarde.zip", {}));
}
