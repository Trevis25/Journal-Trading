/**
 * Fichiers envoyés (captures d'écran des trades), sur le disque du serveur.
 * Pas de service payant : en production, UPLOAD_DIR est un volume Docker.
 */
import {
	mkdir,
	readdir,
	readFile,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import path from "node:path";
import { CAPTURE_KEY, knownCaptureKeys } from "@journal-trading/api/captures";
import type { Database } from "@journal-trading/db";

import { ENV } from "./env.server";

const ROOT = path.resolve(ENV.UPLOAD_DIR);
const CAPTURES = path.join(ROOT, "captures");
await mkdir(CAPTURES, { recursive: true });

/** Chemin absolu d'un fichier, seulement pour une clé de la forme attendue. */
function fileOf(key: string) {
	if (!CAPTURE_KEY.test(key))
		throw new Error(`Clé de fichier invalide : ${key}`);
	return path.join(ROOT, key);
}

export const storage = {
	write: (key: string, bytes: Uint8Array) => writeFile(fileOf(key), bytes),
	read: (key: string) => readFile(fileOf(key)),
	remove: (key: string) => rm(fileOf(key), { force: true }),
};

/** Délai avant qu'un fichier sans trade soit supprimé : couvre un envoi en cours. */
const GRACE_MS = 60 * 60 * 1000;

/**
 * Ménage : supprime les captures dont le trade n'existe plus (trade, compte ou
 * import supprimé : la base efface la ligne en cascade, pas le fichier).
 */
export async function sweepCaptures(db: Database) {
	const names = await readdir(CAPTURES);
	let removed = 0;
	for (let i = 0; i < names.length; i += 500) {
		const keys = names
			.slice(i, i + 500)
			.map((n) => `captures/${n}`)
			.filter((k) => CAPTURE_KEY.test(k));
		const known = await knownCaptureKeys(db, keys);
		for (const key of keys) {
			if (known.has(key)) continue;
			const info = await stat(fileOf(key)).catch(() => null);
			if (info && Date.now() - info.mtimeMs > GRACE_MS) {
				await storage.remove(key);
				removed++;
			}
		}
	}
	if (removed)
		console.log(`[captures] ${removed} fichier(s) orphelin(s) supprimé(s)`);
}

/** Ménage au démarrage, puis toutes les 6 heures. */
export function startCaptureSweep(db: Database) {
	const run = () =>
		sweepCaptures(db).catch((error) =>
			console.error("[captures] ménage impossible", error),
		);
	setTimeout(run, 60_000);
	setInterval(run, 6 * 60 * 60 * 1000);
}
