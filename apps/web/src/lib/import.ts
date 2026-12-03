/**
 * Lecture des relevés de trading exportés par les plateformes (MetaTrader 4 et 5,
 * cTrader) et des fichiers CSV des prop firms.
 *
 * Tout se passe dans le navigateur : le fichier devient un tableau de lignes, on
 * repère la ligne d'en-tête d'après le nom des colonnes (anglais ou français), on
 * associe chaque colonne à un champ, puis chaque ligne devient un trade normalisé.
 * Le trader peut corriger l'association des colonnes avant d'importer.
 */

export type Field =
	| "id"
	| "symbol"
	| "side"
	| "openTime"
	| "closeTime"
	| "quantity"
	| "entryPrice"
	| "exitPrice"
	| "stopLoss"
	| "takeProfit"
	| "profit"
	| "netProfit"
	| "commission"
	| "swap"
	| "taxes";

export const FIELDS: { field: Field; label: string; required?: boolean }[] = [
	{ field: "symbol", label: "Symbole", required: true },
	{ field: "side", label: "Sens (achat / vente)", required: true },
	{ field: "openTime", label: "Date d'ouverture", required: true },
	{ field: "closeTime", label: "Date de clôture" },
	{ field: "profit", label: "Profit (avant frais)" },
	{ field: "netProfit", label: "Profit net (après frais)" },
	{ field: "commission", label: "Commission" },
	{ field: "swap", label: "Swap" },
	{ field: "taxes", label: "Taxes" },
	{ field: "quantity", label: "Taille" },
	{ field: "entryPrice", label: "Prix d'entrée" },
	{ field: "exitPrice", label: "Prix de sortie" },
	{ field: "stopLoss", label: "Stop loss" },
	{ field: "takeProfit", label: "Take profit" },
	{ field: "id", label: "Identifiant (ticket, position)" },
];

export type Mapping = Partial<Record<Field, number>>;
export type Format =
	| "mt4"
	| "mt5"
	| "ctrader"
	| "topstepx"
	| "topstepx_orders"
	| "csv";

export const FORMAT_LABEL: Record<Format, string> = {
	mt4: "Rapport MetaTrader 4",
	mt5: "Rapport MetaTrader 5",
	ctrader: "Relevé cTrader",
	topstepx: "Trades TopstepX",
	topstepx_orders: "Ordres TopstepX",
	csv: "Fichier de trades",
};

// ---------------------------------------------------------------------------
// 1. Fichier → texte

/** Décode le fichier : les rapports MetaTrader 5 sont souvent en UTF-16. */
export async function readText(file: File) {
	const bytes = new Uint8Array(await file.arrayBuffer());
	if (bytes[0] === 0xff && bytes[1] === 0xfe)
		return new TextDecoder("utf-16le").decode(bytes.subarray(2));
	if (bytes[0] === 0xfe && bytes[1] === 0xff)
		return new TextDecoder("utf-16be").decode(bytes.subarray(2));
	// UTF-16 sans marque : un octet nul sur deux.
	let zeros = 0;
	const sample = Math.min(bytes.length, 2000);
	for (let i = 1; i < sample; i += 2) if (bytes[i] === 0) zeros++;
	if (sample > 20 && zeros > sample / 4)
		return new TextDecoder("utf-16le").decode(bytes);
	const text = new TextDecoder("utf-8").decode(bytes);
	return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// ---------------------------------------------------------------------------
// 2. Texte → lignes

const isHtml = (text: string) =>
	/<\s*(table|tr|html)\b/i.test(text.slice(0, 50_000));

/** Toutes les lignes de tous les tableaux HTML, cellules fusionnées dépliées. */
function htmlRows(text: string): string[][] {
	const doc = new DOMParser().parseFromString(text, "text/html");
	const rows: string[][] = [];
	for (const tr of doc.querySelectorAll("tr")) {
		const cells: string[] = [];
		for (const td of tr.querySelectorAll("td, th")) {
			// Cellules masquées servant à aligner les sections (rapports MetaTrader 5).
			if (
				td.classList.contains("hidden") ||
				/display\s*:\s*none/i.test(td.getAttribute("style") ?? "")
			)
				continue;
			const value = (td.textContent ?? "").replace(/\s+/g, " ").trim();
			const span = Math.min(20, Number(td.getAttribute("colspan")) || 1);
			for (let i = 0; i < span; i++) cells.push(i === 0 ? value : "");
		}
		rows.push(cells);
	}
	return rows;
}

/** CSV avec séparateur deviné (virgule, point-virgule, tabulation, barre). */
export function csvRows(text: string): string[][] {
	const lines = text.split(/\r?\n/).slice(0, 20).join("\n");
	const candidates = [",", ";", "\t", "|"];
	const delimiter =
		candidates
			.map((d) => ({ d, n: lines.split(d).length }))
			.sort((a, b) => b.n - a.n)[0]?.d ?? ",";

	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"' && cell === "") quoted = true;
		else if (c === delimiter) {
			row.push(cell.trim());
			cell = "";
		} else if (c === "\n" || c === "\r") {
			if (c === "\r" && text[i + 1] === "\n") i++;
			row.push(cell.trim());
			rows.push(row);
			row = [];
			cell = "";
		} else cell += c;
	}
	if (cell !== "" || row.length) {
		row.push(cell.trim());
		rows.push(row);
	}
	return rows;
}

// ---------------------------------------------------------------------------
// 3. En-tête et association des colonnes

/** « Close Time (UTC+1) » → « closetime » ; « S / L » → « s/l ». */
const compact = (label: string) =>
	label
		.toLowerCase()
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\(.*?\)/g, "")
		.replace(/[^a-z0-9/]+/g, "");

const SYNONYMS: [Field | "time" | "price", RegExp][] = [
	[
		"id",
		/^(ticket|position|positionid|order|orderid|id|tradeid|deal|dealid|numero)$/,
	],
	[
		"symbol",
		/^(symbol|symbole|item|instrument|asset|actif|market|marche|pair|paire|ticker|contractname|contract|contrat)$/,
	],
	["side", /^(type|side|direction|openingdirection|sens|action|buysell)$/],
	[
		"openTime",
		/^(opentime|openingtime|entrytime|opendate|timeopen|dateouverture|heureouverture|ouverture|opened|openedat|enteredat|entrydate|dateentree|open)$/,
	],
	[
		"closeTime",
		/^(closetime|closingtime|exittime|closedate|timeclose|datecloture|heurecloture|cloture|fermeture|closed|closedat|exitedat|exitdate|datesortie|close)$/,
	],
	["time", /^(time|heure|date|datetime|dateheure)$/],
	[
		"quantity",
		/^(volume|size|lot|lots|quantity|closingquantity|qty|quantite|taille|amount)$/,
	],
	[
		"entryPrice",
		/^(entryprice|openprice|openingprice|prixouverture|prixentree|prixdentree|entry)$/,
	],
	[
		"exitPrice",
		/^(exitprice|closeprice|closingprice|prixcloture|prixsortie|prixdesortie|exit)$/,
	],
	["price", /^(price|prix)$/],
	["stopLoss", /^(s\/l|sl|stoploss|stop)$/],
	["takeProfit", /^(t\/p|tp|takeprofit|objectif|target)$/],
	[
		"netProfit",
		/^(net[a-z]{0,3}|netprofit|netpnl|profitnet|resultatnet|netpl)$/,
	],
	[
		"profit",
		/^(profit|grossprofit|gross[a-z]{0,3}|pnl|p\/l|pl|grosspnl|resultat|gain|profitloss)$/,
	],
	["commission", /^(commission|commissions|comm|fee|fees|frais)$/],
	["swap", /^(swap|swaps|rollover|financing|financement|echange)$/],
	["taxes", /^(taxes|tax|taxe)$/],
];

const kindOf = (label: string) => {
	const c = compact(label);
	if (!c) return null;
	return SYNONYMS.find(([, re]) => re.test(c))?.[0] ?? null;
};

/** Associe les colonnes d'une ligne d'en-tête aux champs (« Time » et « Price » en double : ouverture puis clôture). */
export function guessMapping(header: string[]): Mapping {
	const mapping: Mapping = {};
	header.forEach((label, i) => {
		const kind = kindOf(label);
		if (!kind) return;
		const field: Field | null =
			kind === "time"
				? mapping.openTime === undefined
					? "openTime"
					: mapping.closeTime === undefined
						? "closeTime"
						: null
				: kind === "price"
					? mapping.entryPrice === undefined
						? "entryPrice"
						: mapping.exitPrice === undefined
							? "exitPrice"
							: null
					: kind;
		if (field && mapping[field] === undefined) mapping[field] = i;
	});
	return mapping;
}

const headerScore = (row: string[]) => {
	const kinds = new Set(row.map(kindOf).filter(Boolean));
	const essentials =
		(kinds.has("symbol") ? 1 : 0) +
		(kinds.has("side") ? 1 : 0) +
		(kinds.has("profit") || kinds.has("netProfit") ? 1 : 0);
	return essentials === 3 ? kinds.size : 0;
};

// ---------------------------------------------------------------------------
// 4. Valeurs : nombres, dates, sens

/** « 1 234.56 », « 1,234.56 », « 1.234,56 », « (12.5) », « 0.1 / 0.1 » → nombre. */
export function parseNumber(raw: string | undefined): number | null {
	if (raw === undefined) return null;
	let s = raw.split("/")[0]?.trim() ?? "";
	if (!s || s === "-" || s === "—") return null;
	let negative = false;
	if (/^\(.*\)$/.test(s)) {
		negative = true;
		s = s.slice(1, -1);
	}
	s = s.replace(/[\s  '$€£¥]|[A-Za-z]/g, "").replace("−", "-");
	const lastComma = s.lastIndexOf(",");
	const lastDot = s.lastIndexOf(".");
	if (lastComma > -1 && lastDot > -1) {
		// Le dernier séparateur est le décimal.
		s =
			lastComma > lastDot
				? s.replace(/\./g, "").replace(",", ".")
				: s.replace(/,/g, "");
	} else if (lastComma > -1) {
		s = s.replace(",", ".");
	}
	if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
	const n = Number(s);
	return negative ? -n : n;
}

type Parts = {
	y: number;
	m: number;
	d: number;
	h: number;
	mi: number;
	s: number;
};
type DateValue = { parts: Parts } | { absolute: number };

/** Jour en premier (05/11/2024) ou mois en premier (11/05/2024) ? Déduit des valeurs. */
export type DateOrder = "dmy" | "mdy";

export function guessDateOrder(values: string[]): DateOrder {
	for (const v of values) {
		const m = v.match(/^\s*(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}/);
		if (!m) continue;
		if (Number(m[1]) > 12) return "dmy";
		if (Number(m[2]) > 12) return "mdy";
	}
	return "dmy";
}

export function parseDate(
	raw: string | undefined,
	order: DateOrder,
): DateValue | null {
	if (!raw) return null;
	const s = raw.trim();
	// ISO avec fuseau explicite : instant exact.
	if (
		/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(
			s,
		)
	) {
		const t = Date.parse(s);
		return Number.isNaN(t) ? null : { absolute: t };
	}
	let y: number;
	let mo: number;
	let d: number;
	let rest: string;
	const ymd = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(.*)$/);
	const other = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(.*)$/);
	if (ymd) {
		[y, mo, d] = [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])];
		rest = ymd[4] ?? "";
	} else if (other) {
		const a = Number(other[1]);
		const b = Number(other[2]);
		y = Number(other[3]);
		if (y < 100) y += 2000;
		[d, mo] = order === "dmy" ? [a, b] : [b, a];
		rest = other[4] ?? "";
	} else return null;
	const t = rest.match(
		/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?\s*(am|pm)?/i,
	);
	let h = t ? Number(t[1]) : 0;
	const mi = t ? Number(t[2]) : 0;
	const sec = t?.[3] ? Number(t[3]) : 0;
	const ampm = t?.[4]?.toLowerCase();
	if (ampm === "pm" && h < 12) h += 12;
	if (ampm === "am" && h === 12) h = 0;
	if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 59)
		return null;
	// Fuseau écrit après l'heure (« +01:00 », « -0600 », « Z ») : instant exact.
	const tz = t ? rest.match(/\s(Z|[+-]\d{2}:?\d{2})\s*$/i) : null;
	if (tz?.[1]) {
		const z = tz[1].toUpperCase();
		const offset =
			z === "Z"
				? 0
				: (z.startsWith("-") ? -1 : 1) *
					(Number(z.slice(1, 3)) * 60 + Number(z.slice(-2)));
		return {
			absolute: Date.UTC(y, mo - 1, d, h, mi, sec) - offset * 60000,
		};
	}
	return { parts: { y, m: mo, d, h, mi, s: sec } };
}

/** Décalage (en minutes) d'un fuseau IANA à un instant donné. */
function tzOffsetMinutes(utcMs: number, timeZone: string) {
	const f = new Intl.DateTimeFormat("en-US", {
		timeZone,
		hourCycle: "h23",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
	const p = Object.fromEntries(
		f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]),
	);
	const asUtc = Date.UTC(
		Number(p.year),
		Number(p.month) - 1,
		Number(p.day),
		Number(p.hour),
		Number(p.minute),
		Number(p.second),
	);
	return (asUtc - utcMs) / 60000;
}

/** Fuseau des heures du fichier : un fuseau IANA, ou un décalage fixe (« UTC+1 »). */
export type FileZone = { iana: string } | { offsetMinutes: number };

/** Heure « murale » du fichier → instant UTC (ISO). */
export function toIso(value: DateValue, zone: FileZone) {
	if ("absolute" in value) return new Date(value.absolute).toISOString();
	const { y, m, d, h, mi, s } = value.parts;
	const wall = Date.UTC(y, m - 1, d, h, mi, s);
	if ("offsetMinutes" in zone)
		return new Date(wall - zone.offsetMinutes * 60000).toISOString();
	// Deux passes pour tomber juste autour des changements d'heure.
	let utc = wall - tzOffsetMinutes(wall, zone.iana) * 60000;
	utc = wall - tzOffsetMinutes(utc, zone.iana) * 60000;
	return new Date(utc).toISOString();
}

export function parseSide(raw: string | undefined): "long" | "short" | null {
	const s = compact(raw ?? "");
	if (["buy", "achat", "long", "b", "acheter", "bid"].includes(s))
		return "long";
	if (["sell", "vente", "short", "s", "vendre", "ask"].includes(s))
		return "short";
	return null;
}

/** Empreinte stable d'un trade sans identifiant (FNV-1a 64 bits). */
function fingerprint(text: string) {
	let h1 = 0x811c9dc5;
	let h2 = 0x01000193;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 0x01000193);
		h2 = Math.imul(h2 ^ c, 0x811c9dc5);
	}
	return `fp:${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

// ---------------------------------------------------------------------------
// 5. Le fichier complet

export type ParsedFile = {
	format: Format;
	header: string[];
	/** Lignes de données sous l'en-tête (jusqu'à la section suivante). */
	rows: string[][];
	mapping: Mapping;
	dateOrder: DateOrder;
	/** Décalage indiqué dans l'en-tête (« Closing Time (UTC+1) »), sinon null. */
	headerOffset: number | null;
	/** Le fichier liste des transactions entrée/sortie au lieu de positions. */
	dealsOnly: boolean;
};

export class ImportError extends Error {}

export function parseFile(text: string): ParsedFile {
	const all = isHtml(text) ? htmlRows(text) : csvRows(text);
	let headerIndex = -1;
	let best = 0;
	for (let i = 0; i < Math.min(all.length, 2000); i++) {
		const score = headerScore(all[i] ?? []);
		if (score > best) {
			best = score;
			headerIndex = i;
		}
	}
	// CSV aux noms de colonnes inconnus : la première ligne sert d'en-tête et le
	// trader associe lui-même les colonnes.
	const html = isHtml(text);
	if (headerIndex < 0 && !html)
		headerIndex = all.findIndex((r) => r.filter((c) => c !== "").length >= 3);
	if (headerIndex < 0)
		throw new ImportError(
			"Impossible de trouver la liste des trades dans ce fichier : il faut au moins les colonnes symbole, type (achat / vente) et profit.",
		);
	const header = all[headerIndex] ?? [];
	const mapping = guessMapping(header);

	// Lignes de données : jusqu'au titre de la section suivante ou à un autre en-tête.
	const rows: string[][] = [];
	for (let i = headerIndex + 1; i < all.length; i++) {
		const row = all[i] ?? [];
		const filled = new Set(row.filter((c) => c !== ""));
		if (filled.size === 0) continue;
		// Titre de section (« Orders », « Open Trades: »…) : texte seul en première
		// colonne. Les commentaires d'ordre de MetaTrader 4, eux, sont en fin de ligne.
		if (rows.length > 0 && filled.size === 1 && row.length > 2 && row[0]) break;
		if (headerScore(row) > 0) break;
		// Lignes de total ou de sous-titre : trop courtes pour être un trade.
		if (filled.size <= 3) continue;
		rows.push(row);
	}

	// Plusieurs colonnes possibles pour le sens (« Type », « Direction »…) :
	// on garde celle dont les valeurs sont vraiment des achats et des ventes.
	const sideColumns = header
		.map((label, i) => (kindOf(label) === "side" ? i : -1))
		.filter((i) => i > -1);
	if (sideColumns.length > 1) {
		const sample = rows.slice(0, 200);
		mapping.side = sideColumns
			.map((i) => ({
				i,
				n: sample.filter((r) => parseSide(r[i]) !== null).length,
			}))
			.sort((a, b) => b.n - a.n)[0]?.i;
	}

	const labels = header.map(compact);
	const format: Format =
		labels.includes("positiondisposition") &&
		labels.includes("executeprice") &&
		labels.includes("contractname")
			? "topstepx_orders"
			: labels.includes("contractname") &&
					labels.includes("enteredat") &&
					labels.includes("exitedat")
				? "topstepx"
				: labels.includes("item") && labels.includes("ticket")
					? "mt4"
					: labels.includes("position") && labels.includes("s/l")
						? "mt5"
						: labels.includes("openingdirection") ||
								/ctrader/i.test(text.slice(0, 5000))
							? "ctrader"
							: "csv";

	// Colonnes de dates : on vérifie qu'elles contiennent bien des dates, sinon on
	// cherche les colonnes qui en contiennent (première = ouverture, seconde = clôture).
	const sample = rows.slice(0, 100);
	const order = guessDateOrder(
		sample.flatMap((r) => r.filter((c) => /\d[./-]\d/.test(c))),
	);
	const isDateColumn = (i: number | undefined) =>
		i !== undefined &&
		sample.length > 0 &&
		sample.filter((r) => parseDate(r[i], order) !== null).length >=
			sample.length / 2;
	if (
		!isDateColumn(mapping.openTime) ||
		(mapping.closeTime !== undefined && !isDateColumn(mapping.closeTime))
	) {
		const dateColumns = header.map((_, i) => i).filter((i) => isDateColumn(i));
		mapping.openTime = dateColumns[0];
		mapping.closeTime = dateColumns[1];
	}

	// Rapport MetaTrader 5 en vue « Transactions » : une ligne par entrée et par sortie.
	const directionCol = labels.indexOf("direction");
	const dealsOnly =
		directionCol > -1 &&
		rows.some((r) => /^(in|out|in\/out)$/i.test(r[directionCol] ?? ""));

	const timeHeader = [mapping.closeTime, mapping.openTime]
		.map((i) => (i === undefined ? "" : (header[i] ?? "")))
		.join(" ");
	const off = timeHeader.match(/utc\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?/i);
	const headerOffset = off
		? (off[1] === "-" ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3] ?? 0))
		: null;

	const dateValues = rows
		.slice(0, 200)
		.flatMap((r) =>
			[mapping.openTime, mapping.closeTime].map((i) =>
				i === undefined ? "" : (r[i] ?? ""),
			),
		);

	return {
		format,
		header,
		rows,
		mapping,
		// TopstepX (américain) : toujours mois / jour / année.
		dateOrder:
			format === "topstepx" || format === "topstepx_orders"
				? "mdy"
				: guessDateOrder(dateValues),
		headerOffset,
		dealsOnly,
	};
}

export type NormalizedTrade = {
	externalId: string;
	symbol: string;
	side: "long" | "short";
	openedAt: string;
	closedAt: string | null;
	quantity: number | null;
	entryPrice: number | null;
	exitPrice: number | null;
	stopLoss: number | null;
	takeProfit: number | null;
	grossPnl: number;
	fees: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Lignes du fichier → trades prêts à envoyer, et lignes ignorées avec leur raison. */
export function normalize(
	file: ParsedFile,
	mapping: Mapping,
	zone: FileZone,
	dateOrder: DateOrder,
) {
	if (file.format === "topstepx_orders") return normalizeTopstepOrders(file);
	const trades: NormalizedTrade[] = [];
	const skipped: { line: number; reason: string; preview: string }[] = [];
	const cell = (row: string[], f: Field) =>
		mapping[f] === undefined ? undefined : row[mapping[f] as number];
	const num = (row: string[], f: Field) => parseNumber(cell(row, f));
	const hasFees =
		mapping.commission !== undefined ||
		mapping.swap !== undefined ||
		mapping.taxes !== undefined;

	const processRow = (row: string[], i: number) => {
		const skip = (reason: string) =>
			skipped.push({
				line: i + 1,
				reason,
				preview: row.filter(Boolean).slice(0, 6).join(" · "),
			});
		const sideRaw = cell(row, "side") ?? "";
		// Ligne de total (ni type ni symbole) : rien à signaler.
		if (!sideRaw.trim() && !(cell(row, "symbol") ?? "").trim()) return;
		const side = parseSide(sideRaw);
		if (!side)
			return skip(
				/balance|credit|deposit|withdraw|depot|retrait/i.test(sideRaw)
					? "dépôt, retrait ou crédit (pas un trade)"
					: `type « ${sideRaw} » : ni un achat ni une vente (ordre annulé ?)`,
			);
		const symbol = (cell(row, "symbol") ?? "").trim();
		if (!symbol) return skip("symbole manquant");
		const opened = parseDate(cell(row, "openTime"), dateOrder);
		if (!opened) return skip("date d'ouverture illisible");
		const closedRaw = cell(row, "closeTime");
		const closed = closedRaw ? parseDate(closedRaw, dateOrder) : null;
		if (closedRaw && !closed) return skip("date de clôture illisible");

		const profit = num(row, "profit");
		const net = num(row, "netProfit");
		if (profit === null && net === null)
			return skip("trade encore ouvert ou sans profit");
		const fileFees = hasFees
			? Math.abs(num(row, "commission") ?? 0) +
				Math.abs(num(row, "taxes") ?? 0) -
				(num(row, "swap") ?? 0)
			: 0;
		let gross: number;
		let fees: number;
		if (profit !== null && net !== null) {
			gross = profit;
			fees = profit - net;
		} else if (profit !== null) {
			gross = profit;
			fees = fileFees;
		} else {
			fees = fileFees;
			gross = (net ?? 0) + fees;
		}

		const openedAt = toIso(opened, zone);
		const closedAt = closed ? toIso(closed, zone) : null;
		if (closedAt && closedAt < openedAt)
			return skip("clôture avant l'ouverture");
		const positive = (v: number | null) => (v !== null && v > 0 ? v : null);

		const base = {
			symbol: symbol.toUpperCase().slice(0, 30),
			side,
			openedAt,
			closedAt,
			quantity: positive(num(row, "quantity")),
			entryPrice: positive(num(row, "entryPrice")),
			exitPrice: positive(num(row, "exitPrice")),
			stopLoss: positive(num(row, "stopLoss")),
			takeProfit: positive(num(row, "takeProfit")),
			grossPnl: round2(gross),
			fees: round2(fees),
		};
		const id = (cell(row, "id") ?? "").trim();
		trades.push({
			externalId: id
				? id.slice(0, 120)
				: fingerprint(JSON.stringify(Object.values(base))),
			...base,
		});
	};
	for (const [i, row] of file.rows.entries()) processRow(row, i);
	return { trades, skipped };
}

// ---------------------------------------------------------------------------
// 7. Export « Orders » de TopstepX : une ligne par ordre, pas par trade.
// On rejoue les ordres exécutés dans l'ordre et on reconstitue chaque trade
// (de position nulle à position nulle), avec son résultat en dollars.

/** Valeur d'un point en dollars, par contrat à terme (racine du symbole). */
export const FUTURES_POINT_VALUE: Record<string, number> = {
	ES: 50,
	MES: 5,
	NQ: 20,
	MNQ: 2,
	YM: 5,
	MYM: 0.5,
	RTY: 50,
	M2K: 5,
	NKD: 5,
	CL: 1000,
	MCL: 100,
	NG: 10000,
	GC: 100,
	MGC: 10,
	SI: 5000,
	HG: 25000,
	"6E": 125000,
	M6E: 12500,
	"6B": 62500,
	"6J": 12500000,
	"6A": 100000,
	"6C": 100000,
	ZB: 1000,
	ZN: 1000,
	ZF: 1000,
	ZT: 2000,
	ZC: 50,
	ZS: 50,
	ZW: 50,
	HE: 400,
	LE: 400,
	MBT: 0.1,
	MET: 0.1,
};

/** « MNQZ6 » → « MNQ » (mois de livraison et année retirés). */
export function futuresRoot(contract: string) {
	const m = contract
		.trim()
		.toUpperCase()
		.match(/^([A-Z0-9]+?)([FGHJKMNQUVXZ])(\d{1,2})$/);
	return m?.[1] ?? contract.trim().toUpperCase();
}

function normalizeTopstepOrders(file: ParsedFile) {
	const trades: NormalizedTrade[] = [];
	const skipped: { line: number; reason: string; preview: string }[] = [];
	const labels = file.header.map(compact);
	const col = (name: string) => labels.indexOf(name);
	const c = {
		id: col("id"),
		account: col("accountname"),
		contract: col("contractname"),
		status: col("status"),
		size: col("size"),
		side: col("side"),
		filledAt: col("filledat"),
		price: col("executeprice"),
	};
	const preview = (row: string[]) =>
		[row[c.contract], row[c.side], row[c.size], row[c.filledAt]]
			.filter(Boolean)
			.join(" · ");

	type Fill = {
		line: number;
		id: string;
		key: string;
		contract: string;
		dir: 1 | -1;
		qty: number;
		price: number;
		at: number;
	};
	const fills: Fill[] = [];
	for (const [i, row] of file.rows.entries()) {
		const status = compact(row[c.status] ?? "");
		if (status !== "filled") {
			skipped.push({
				line: i + 1,
				reason:
					status === "cancelled" || status === "canceled"
						? "ordre annulé (jamais exécuté)"
						: `ordre non exécuté (${row[c.status] ?? "?"})`,
				preview: preview(row),
			});
			continue;
		}
		const side = parseSide(row[c.side]);
		const qty = parseNumber(row[c.size]);
		const price = parseNumber(row[c.price]);
		const at = parseDate(row[c.filledAt], "mdy");
		const contract = (row[c.contract] ?? "").trim().toUpperCase();
		if (!side || !qty || !price || !at || !contract) {
			skipped.push({
				line: i + 1,
				reason: "ordre exécuté illisible (sens, taille, prix ou heure)",
				preview: preview(row),
			});
			continue;
		}
		fills.push({
			line: i + 1,
			id: (row[c.id] ?? "").trim() || String(i + 1),
			key: `${row[c.account] ?? ""}|${contract}`,
			contract,
			dir: side === "long" ? 1 : -1,
			qty: Math.abs(qty),
			price,
			at: Date.parse(toIso(at, { offsetMinutes: 0 })),
		});
	}
	fills.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

	type Open = {
		dir: 1 | -1;
		pos: number;
		avgEntry: number;
		entered: number;
		exitQty: number;
		exitNotional: number;
		points: number;
		openedAt: number;
		firstId: string;
		lines: number[];
	};
	const open = new Map<string, Open>();

	const close = (key: string, o: Open, contract: string, at: number) => {
		open.delete(key);
		const pointValue = FUTURES_POINT_VALUE[futuresRoot(contract)];
		if (pointValue === undefined) {
			skipped.push({
				line: o.lines[0] ?? 0,
				reason: `valeur du point inconnue pour ${contract} : résultat impossible à calculer`,
				preview: contract,
			});
			return;
		}
		trades.push({
			externalId: `topstepx:${key}:${o.firstId}`.slice(0, 120),
			symbol: contract.slice(0, 30),
			side: o.dir === 1 ? "long" : "short",
			openedAt: new Date(o.openedAt).toISOString(),
			closedAt: new Date(at).toISOString(),
			quantity: o.entered,
			entryPrice: Math.round(o.avgEntry * 1e6) / 1e6,
			exitPrice:
				o.exitQty > 0
					? Math.round((o.exitNotional / o.exitQty) * 1e6) / 1e6
					: null,
			stopLoss: null,
			takeProfit: null,
			grossPnl: round2(o.points * pointValue),
			// Cet export ne contient pas les commissions : résultat avant frais.
			fees: 0,
		});
	};

	for (const f of fills) {
		let qty = f.qty;
		while (qty > 0) {
			const o = open.get(f.key);
			if (!o) {
				open.set(f.key, {
					dir: f.dir,
					pos: qty,
					avgEntry: f.price,
					entered: qty,
					exitQty: 0,
					exitNotional: 0,
					points: 0,
					openedAt: f.at,
					firstId: f.id,
					lines: [f.line],
				});
				qty = 0;
			} else if (o.dir === f.dir) {
				// Renforcement : prix d'entrée moyen.
				o.avgEntry = (o.avgEntry * o.pos + f.price * qty) / (o.pos + qty);
				o.pos += qty;
				o.entered += qty;
				o.lines.push(f.line);
				qty = 0;
			} else {
				// Allègement ou clôture (le surplus éventuel ouvre un trade inverse).
				const closing = Math.min(qty, o.pos);
				o.points += (f.price - o.avgEntry) * closing * o.dir;
				o.exitQty += closing;
				o.exitNotional += f.price * closing;
				o.pos -= closing;
				o.lines.push(f.line);
				qty -= closing;
				if (o.pos === 0) close(f.key, o, f.contract, f.at);
			}
		}
	}
	for (const o of open.values())
		skipped.push({
			line: o.lines[0] ?? 0,
			reason: "position encore ouverte à la fin du fichier",
			preview: `${o.dir === 1 ? "Achat" : "Vente"} · ${o.pos}`,
		});
	trades.sort((a, b) => a.openedAt.localeCompare(b.openedAt));
	return { trades, skipped };
}
