/**
 * Export des données du trader : le CSV de ses trades (avec les filtres de la
 * page Trades) et la sauvegarde complète (ZIP : données, trades, captures).
 *
 * Il suffit d'être connecté : un abonnement expiré n'empêche jamais de
 * récupérer ses données (portabilité, RGPD).
 */
import {
	loadBackup,
	loadExportTrades,
	localStamp,
	tradesCsv,
} from "@journal-trading/api/export";
import {
	tradeFilters,
	tradeFilterWhere,
} from "@journal-trading/api/trade-filters";
import { timezone } from "@journal-trading/api/trading";
import { Hono } from "hono";

import { auth, db } from "../services";
import { storage } from "../storage";
import { type ZipFile, zipStream } from "../zip";

export const exports = new Hono();

const encoder = new TextEncoder();

const download = (name: string) => ({
	"Content-Disposition": `attachment; filename="${name}"`,
	"Cache-Control": "no-store",
	"X-Content-Type-Options": "nosniff",
});

const today = (tz: string) => localStamp(tz)(new Date()).slice(0, 10);

async function sessionOf(headers: Headers) {
	return auth.api.getSession({ headers }).catch(() => null);
}

/** Trades en CSV, avec les mêmes filtres que la liste (paramètres de l'URL). */
exports.get("/trades.csv", async (c) => {
	const session = await sessionOf(c.req.raw.headers);
	if (!session) return c.text("Connecte-toi pour exporter tes trades.", 401);
	const input = tradeFilters.safeParse(c.req.query());
	if (!input.success) return c.text("Filtres invalides.", 400);

	const userId = session.user.id;
	const rows = await loadExportTrades(
		db,
		userId,
		tradeFilterWhere(userId, input.data),
	);
	return c.body(tradesCsv(rows, input.data.tz), 200, {
		"Content-Type": "text/csv; charset=utf-8",
		...download(`trades-${today(input.data.tz)}.csv`),
	});
});

/**
 * Une seule sauvegarde à la fois par trader : elle relit toutes ses captures.
 * Une sauvegarde jamais lue (téléchargement abandonné) libère la place après 10 min.
 */
const running = new Map<string, number>();
const STALE_MS = 10 * 60 * 1000;
const isRunning = (userId: string) =>
	Date.now() - (running.get(userId) ?? 0) < STALE_MS;

/** Sauvegarde complète : donnees.json, trades.csv, captures/ et LISEZMOI.txt. */
exports.get("/sauvegarde.zip", async (c) => {
	const session = await sessionOf(c.req.raw.headers);
	if (!session)
		return c.text("Connecte-toi pour télécharger ta sauvegarde.", 401);
	const parsed = timezone.safeParse(c.req.query("tz"));
	if (!parsed.success) return c.text("Fuseau horaire invalide.", 400);
	const tz = parsed.data;
	const userId = session.user.id;
	if (isRunning(userId))
		return c.text("Une sauvegarde est déjà en cours de téléchargement.", 429);

	running.set(userId, Date.now());
	let backup: Awaited<ReturnType<typeof loadBackup>>;
	let trades: Awaited<ReturnType<typeof loadExportTrades>>;
	try {
		[backup, trades] = await Promise.all([
			loadBackup(db, userId, tz),
			loadExportTrades(db, userId, tradeFilterWhere(userId, { tz: tz })),
		]);
	} catch (error) {
		running.delete(userId);
		throw error;
	}
	const now = new Date();

	async function* files(): AsyncGenerator<ZipFile> {
		try {
			yield {
				name: "donnees.json",
				data: encoder.encode(JSON.stringify(backup.data, null, 2)),
				compress: true,
				date: now,
			};
			yield {
				name: "trades.csv",
				data: encoder.encode(tradesCsv(trades, tz)),
				compress: true,
				date: now,
			};
			const missing: string[] = [];
			for (const capture of backup.captures) {
				const bytes = await storage.read(capture.storageKey).catch(() => null);
				if (!bytes) {
					missing.push(capture.path);
					continue;
				}
				yield { name: capture.path, data: bytes, date: now };
			}
			yield {
				name: "LISEZMOI.txt",
				data: encoder.encode(readme(tz, now, backup, missing)),
				compress: true,
				date: now,
			};
		} finally {
			running.delete(userId);
		}
	}

	return c.body(zipStream(files()), 200, {
		"Content-Type": "application/zip",
		...download(`sauvegarde-journal-${today(tz)}.zip`),
	});
});

function readme(
	tz: string,
	now: Date,
	backup: Awaited<ReturnType<typeof loadBackup>>,
	missing: string[],
) {
	const d = backup.data;
	const n = (count: number, one: string, many: string) =>
		`${count} ${count > 1 ? many : one}`;
	const lines = [
		"Sauvegarde de ton journal de trading",
		"====================================",
		"",
		`Créée le ${localStamp(tz)(now)} (${tz}).`,
		"",
		"Contenu",
		"-------",
		`- trades.csv : ${n(d.trades.length, "trade", "trades")}, un par ligne. S'ouvre dans Excel, LibreOffice ou Google Sheets.`,
		`  Les heures sont celles de ton fuseau (${tz}). Séparateur « ; », virgule décimale.`,
		"  Ce fichier se réimporte tel quel dans le journal (page Importer).",
		"- donnees.json : toutes tes données, lisibles par un programme :",
		`  ${n(d.accounts.length, "compte", "comptes")}, ${n(d.setups.length, "stratégie", "stratégies")}, ${n(d.rules.length, "règle", "règles")},`,
		`  ${n(d.trades.length, "trade", "trades")} avec check-in, score et erreurs,`,
		`  ${n(d.journal.length, "journée", "journées")} de journal, ${n(d.weeklyReviews.length, "revue", "revues")} de la semaine,`,
		`  ${n(d.imports.length, "import", "imports")} de fichier et ton profil de trader.`,
		"  Les dates y sont en UTC (format ISO 8601).",
		`- captures/ : ${n(backup.captures.length - missing.length, "capture", "captures")} d'écran, nommées jour_symbole_identifiant.`,
		"  Dans donnees.json, chaque trade liste ses captures (champ « captures »).",
	];
	if (missing.length)
		lines.push(
			"",
			`Attention : ${n(missing.length, "capture introuvable", "captures introuvables")} sur le serveur, donc absente${missing.length > 1 ? "s" : ""} de l'archive :`,
			...missing.map((m) => `  ${m}`),
		);
	lines.push(
		"",
		"Garde cette archive en lieu sûr : elle contient tes notes et ton état d'esprit.",
		"",
	);
	return lines.join("\r\n");
}
