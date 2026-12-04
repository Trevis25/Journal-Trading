/**
 * Export des données du trader : ses trades en CSV (lisible par Excel en
 * français et relisible par l'import du journal) et une sauvegarde complète
 * (toutes ses données en JSON, plus ses captures d'écran).
 *
 * Portabilité (RGPD) : l'export reste ouvert sans abonnement actif.
 */
import type { Database } from "@journal-trading/db";
import {
	journalEntry,
	rule,
	setup,
	tag,
	trade,
	tradeAttachment,
	tradeImport,
	traderProfile,
	tradeTag,
	tradingAccount,
	user,
	weeklyReview,
} from "@journal-trading/db/schema/index";
import { asc, eq, type SQL, sql } from "drizzle-orm";

import { CAPTURE_KEY } from "./captures";
import {
	EMOTION_AFTER_LABEL,
	EMOTION_BEFORE_INFO,
	type EmotionAfter,
	type EmotionBefore,
} from "./score";
import { tradeMoment } from "./trading";

// --- Mise en forme -------------------------------------------------------------

const ASSET_CLASS_LABEL: Record<string, string> = {
	forex: "Forex",
	indices: "Indices",
	crypto: "Crypto",
	stocks: "Actions",
	commodities: "Matières premières",
	futures: "Futures",
	options: "Options",
};
const STATUS_LABEL = { open: "Ouvert", closed: "Clôturé", canceled: "Annulé" };
const SOURCE_LABEL = { manual: "Saisie", file: "Import", api: "Connexion" };

const yesNo = (v: boolean | null) => (v === null ? "" : v ? "oui" : "non");

/**
 * Nombre avec une virgule décimale (Excel en français). `digits` fixe les
 * décimales (montants) ; sinon les zéros inutiles des prix sont retirés.
 */
function decimal(v: string | number | null, digits?: number) {
	if (v === null) return "";
	const n = Number(v);
	if (!Number.isFinite(n)) return "";
	let s = digits === undefined ? String(v) : n.toFixed(digits);
	if (digits === undefined && s.includes(".")) s = s.replace(/\.?0+$/, "");
	return s.replace(".", ",");
}

/** Date et heure dans le fuseau du trader : « 2026-12-03 14:05:00 ». */
export function localStamp(tz: string) {
	const format = new Intl.DateTimeFormat("en-GB", {
		timeZone: tz,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});
	return (d: Date | null) => {
		if (!d) return "";
		const p = Object.fromEntries(
			format.formatToParts(d).map((x) => [x.type, x.value]),
		);
		return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
	};
}

/**
 * Cellule CSV (séparateur « ; »). Un texte qui commence par = + - @ est
 * précédé d'une apostrophe : un tableur ne l'exécutera pas comme une formule.
 */
function cell(value: string) {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[";\r\n]|^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const csvLine = (cells: string[]) => cells.join(";");

/** BOM UTF-8 : Excel lit alors correctement les accents. */
const BOM = "﻿";

// --- Trades (CSV) -----------------------------------------------------------------

/** Trades exportés, du plus ancien au plus récent. La condition doit viser le trader. */
export async function loadExportTrades(
	db: Database,
	userId: string,
	where: SQL | undefined,
) {
	const [rows, tags] = await Promise.all([
		db
			.select({
				id: trade.id,
				externalId: trade.externalId,
				accountName: tradingAccount.name,
				currency: tradingAccount.currency,
				symbol: trade.symbol,
				assetClass: trade.assetClass,
				side: trade.side,
				status: trade.status,
				openedAt: trade.openedAt,
				closedAt: trade.closedAt,
				quantity: trade.quantity,
				entryPrice: trade.entryPrice,
				exitPrice: trade.exitPrice,
				stopLoss: trade.stopLoss,
				takeProfit: trade.takeProfit,
				fees: trade.fees,
				pnl: trade.pnl,
				rMultiple: trade.rMultiple,
				setupName: setup.name,
				setupRules: setup.rules,
				rulesFollowed: trade.rulesFollowed,
				emotionBefore: trade.emotionBefore,
				emotionIntensity: trade.emotionIntensity,
				emotionAfter: trade.emotionAfter,
				followedPlan: trade.followedPlan,
				stopPlaced: trade.stopPlaced,
				sizeRespected: trade.sizeRespected,
				exitAsPlanned: trade.exitAsPlanned,
				score: trade.score,
				scoreDiscipline: trade.scoreDiscipline,
				scorePsychology: trade.scorePsychology,
				scoreExecution: trade.scoreExecution,
				notes: trade.notes,
				source: trade.source,
			})
			.from(trade)
			.innerJoin(tradingAccount, eq(trade.accountId, tradingAccount.id))
			.leftJoin(setup, eq(trade.setupId, setup.id))
			.where(where)
			.orderBy(asc(tradeMoment), asc(trade.createdAt)),
		mistakesByTrade(db, userId),
	]);
	return rows.map((r) => ({ ...r, mistakes: tags.get(r.id) ?? [] }));
}
type ExportTrade = Awaited<ReturnType<typeof loadExportTrades>>[number];

/** Étiquettes d'erreurs de tous les trades du trader. */
async function mistakesByTrade(db: Database, userId: string) {
	const rows = await db
		.select({ tradeId: tradeTag.tradeId, name: tag.name })
		.from(tradeTag)
		.innerJoin(tag, eq(tradeTag.tagId, tag.id))
		.where(eq(tag.userId, userId))
		.orderBy(tag.name);
	const out = new Map<string, string[]>();
	for (const r of rows)
		out.set(r.tradeId, [...(out.get(r.tradeId) ?? []), r.name]);
	return out;
}

/**
 * Le CSV des trades. Les intitulés des colonnes de prix, de dates et de
 * résultat sont ceux que reconnaît l'import : le fichier se réimporte tel quel.
 * « Symbole » doit rester avant « Marché » (l'import prendrait sinon le marché
 * pour le symbole).
 */
export function tradesCsv(rows: ExportTrade[], tz: string) {
	const stamp = localStamp(tz);
	const header = [
		"ID",
		"Compte",
		"Devise",
		"Symbole",
		"Marché",
		"Sens",
		"Statut",
		`Ouverture (${tz})`,
		`Clôture (${tz})`,
		"Quantité",
		"Prix d'entrée",
		"Prix de sortie",
		"Stop",
		"Take profit",
		"Frais",
		"Résultat net",
		"R",
		"Stratégie",
		"Règles respectées",
		"Émotion avant",
		"Intensité",
		"Émotion après",
		"Plan suivi",
		"Stop placé",
		"Taille respectée",
		"Sortie prévue",
		"Score",
		"Discipline",
		"Psychologie",
		"Exécution",
		"Erreurs",
		"Notes",
		"Source",
	];
	const lines = rows.map((t) => {
		const rules = t.setupRules ?? [];
		const followed = rules.filter((r) => t.rulesFollowed.includes(r.id));
		return csvLine([
			cell(t.externalId ?? t.id),
			cell(t.accountName),
			t.currency,
			cell(t.symbol),
			t.assetClass ? (ASSET_CLASS_LABEL[t.assetClass] ?? t.assetClass) : "",
			t.side === "long" ? "Long" : "Short",
			STATUS_LABEL[t.status],
			stamp(t.openedAt),
			stamp(t.closedAt),
			decimal(t.quantity),
			decimal(t.entryPrice),
			decimal(t.exitPrice),
			decimal(t.stopLoss),
			decimal(t.takeProfit),
			decimal(t.fees, 2),
			decimal(t.pnl, 2),
			decimal(t.rMultiple),
			cell(t.setupName ?? ""),
			rules.length ? `${followed.length} sur ${rules.length}` : "",
			t.emotionBefore
				? EMOTION_BEFORE_INFO[t.emotionBefore as EmotionBefore].label
				: "",
			t.emotionIntensity === null ? "" : String(t.emotionIntensity),
			t.emotionAfter ? EMOTION_AFTER_LABEL[t.emotionAfter as EmotionAfter] : "",
			yesNo(t.followedPlan),
			yesNo(t.stopPlaced),
			yesNo(t.sizeRespected),
			yesNo(t.exitAsPlanned),
			t.score === null ? "" : String(t.score),
			t.scoreDiscipline === null ? "" : String(t.scoreDiscipline),
			t.scorePsychology === null ? "" : String(t.scorePsychology),
			t.scoreExecution === null ? "" : String(t.scoreExecution),
			cell(t.mistakes.join(", ")),
			cell(t.notes ?? ""),
			SOURCE_LABEL[t.source],
		]);
	});
	return `${BOM}${[csvLine(header), ...lines].join("\r\n")}\r\n`;
}

// --- Sauvegarde complète -------------------------------------------------------

const toNumber = (v: string | null) => (v === null ? null : Number(v));

/** Retire l'identifiant du trader (inutile dans sa propre sauvegarde). */
function withoutUser<T extends { userId: string }>(row: T) {
	const { userId: _, ...rest } = row;
	return rest;
}

/** Nom de fichier sûr : lettres, chiffres, point, tiret. */
const safeName = (s: string) =>
	s
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/[^A-Za-z0-9.-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 30) || "trade";

/**
 * Toutes les données du trader, prêtes pour donnees.json, et la liste de ses
 * captures (clé de stockage → chemin dans l'archive).
 */
export async function loadBackup(db: Database, userId: string, tz: string) {
	const [
		[me],
		[profile],
		accounts,
		setups,
		rules,
		mistakes,
		trades,
		tradeTags,
		attachments,
		journal,
		reviews,
		imports,
	] = await Promise.all([
		db
			.select({ name: user.name, email: user.email, createdAt: user.createdAt })
			.from(user)
			.where(eq(user.id, userId)),
		db.select().from(traderProfile).where(eq(traderProfile.userId, userId)),
		db
			.select()
			.from(tradingAccount)
			.where(eq(tradingAccount.userId, userId))
			.orderBy(asc(tradingAccount.createdAt)),
		db
			.select()
			.from(setup)
			.where(eq(setup.userId, userId))
			.orderBy(asc(setup.createdAt)),
		db
			.select()
			.from(rule)
			.where(eq(rule.userId, userId))
			.orderBy(asc(rule.createdAt)),
		db
			.select({ id: tag.id, name: tag.name, color: tag.color })
			.from(tag)
			.where(eq(tag.userId, userId))
			.orderBy(tag.name),
		db
			.select()
			.from(trade)
			.where(eq(trade.userId, userId))
			.orderBy(asc(tradeMoment), asc(trade.createdAt)),
		db
			.select({ tradeId: tradeTag.tradeId, tagId: tradeTag.tagId })
			.from(tradeTag)
			.innerJoin(tag, eq(tradeTag.tagId, tag.id))
			.where(eq(tag.userId, userId)),
		db
			.select({
				id: tradeAttachment.id,
				tradeId: tradeAttachment.tradeId,
				storageKey: tradeAttachment.storageKey,
				contentType: tradeAttachment.contentType,
				createdAt: tradeAttachment.createdAt,
			})
			.from(tradeAttachment)
			.innerJoin(trade, eq(tradeAttachment.tradeId, trade.id))
			.where(eq(trade.userId, userId))
			.orderBy(asc(tradeAttachment.createdAt)),
		db
			.select({
				day: sql<string>`${journalEntry.day}::text`,
				premarketPlan: journalEntry.premarketPlan,
				review: journalEntry.review,
				mood: journalEntry.mood,
				energy: journalEntry.energy,
				sleepHours: journalEntry.sleepHours,
				createdAt: journalEntry.createdAt,
				updatedAt: journalEntry.updatedAt,
			})
			.from(journalEntry)
			.where(eq(journalEntry.userId, userId))
			.orderBy(asc(journalEntry.day)),
		db
			.select({
				weekStart: sql<string>`${weeklyReview.weekStart}::text`,
				rating: weeklyReview.rating,
				objective: weeklyReview.objective,
				objectiveKept: weeklyReview.objectiveKept,
				wentWell: weeklyReview.wentWell,
				costMe: weeklyReview.costMe,
				nextObjective: weeklyReview.nextObjective,
				createdAt: weeklyReview.createdAt,
				updatedAt: weeklyReview.updatedAt,
			})
			.from(weeklyReview)
			.where(eq(weeklyReview.userId, userId))
			.orderBy(asc(weeklyReview.weekStart)),
		db
			.select()
			.from(tradeImport)
			.where(eq(tradeImport.userId, userId))
			.orderBy(asc(tradeImport.createdAt)),
	]);

	const tagName = new Map(mistakes.map((m) => [m.id, m.name]));
	const tagsOf = new Map<string, string[]>();
	for (const t of tradeTags) {
		const name = tagName.get(t.tagId);
		if (name) tagsOf.set(t.tradeId, [...(tagsOf.get(t.tradeId) ?? []), name]);
	}

	// Captures : rangées par jour et symbole, lisibles dans l'archive.
	const day = localStamp(tz);
	const tradeById = new Map(trades.map((t) => [t.id, t]));
	const captures: { path: string; storageKey: string }[] = [];
	const capturesOf = new Map<string, string[]>();
	for (const a of attachments) {
		const t = tradeById.get(a.tradeId);
		if (!t || !CAPTURE_KEY.test(a.storageKey)) continue;
		const ext = a.storageKey.slice(a.storageKey.lastIndexOf("."));
		const path = `captures/${day(t.openedAt).slice(0, 10)}_${safeName(t.symbol)}_${a.id.slice(0, 8)}${ext}`;
		captures.push({ path, storageKey: a.storageKey });
		capturesOf.set(t.id, [...(capturesOf.get(t.id) ?? []), path]);
	}

	const data = {
		format: "journal-trading/sauvegarde",
		version: 1,
		exportedAt: new Date().toISOString(),
		timezone: tz,
		user: me ?? null,
		profile: profile ? withoutUser(profile) : null,
		accounts: accounts.map((a) => ({
			...withoutUser(a),
			initialBalance: Number(a.initialBalance),
		})),
		setups: setups.map(withoutUser),
		rules: rules.map(withoutUser),
		mistakes: mistakes.map(({ name, color }) => ({ name, color })),
		trades: trades.map((t) => ({
			...withoutUser(t),
			quantity: toNumber(t.quantity),
			entryPrice: toNumber(t.entryPrice),
			exitPrice: toNumber(t.exitPrice),
			stopLoss: toNumber(t.stopLoss),
			takeProfit: toNumber(t.takeProfit),
			fees: Number(t.fees),
			pnl: toNumber(t.pnl),
			rMultiple: toNumber(t.rMultiple),
			mistakes: tagsOf.get(t.id) ?? [],
			captures: capturesOf.get(t.id) ?? [],
		})),
		journal: journal.map((j) => ({
			...j,
			sleepHours: toNumber(j.sleepHours),
		})),
		weeklyReviews: reviews,
		imports: imports.map(withoutUser),
	};
	return { data, captures, counts: { trades: trades.length } };
}
