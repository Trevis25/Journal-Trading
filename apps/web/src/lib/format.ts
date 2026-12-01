/**
 * Formats d'affichage (fr-FR).
 * La police n'a pas l'espace fine insécable (U+202F) qu'utilise Intl en français :
 * on la remplace par une espace insécable classique (U+00A0).
 */
const fixSpaces = (s: string) => s.replace(/ /g, " ");

const moneyFormats = new Map<string, Intl.NumberFormat>();

/**
 * Montant dans la devise du compte. `signed` : « +120,00 $ » / « −80,00 $ ».
 * `compact` : « 12,5 k $ » ; `decimals` : nombre de décimales (2 par défaut).
 */
export function money(
	value: number,
	currency: string,
	{ signed = false, compact = false, decimals = 2 } = {},
) {
	const key = `${currency}|${signed}|${compact}|${decimals}`;
	let f = moneyFormats.get(key);
	if (!f) {
		f = new Intl.NumberFormat("fr-FR", {
			style: "currency",
			currency,
			currencyDisplay: "narrowSymbol",
			signDisplay: signed ? "exceptZero" : "auto",
			...(compact
				? { notation: "compact", maximumFractionDigits: 1 }
				: { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
		});
		moneyFormats.set(key, f);
	}
	return fixSpaces(f.format(value)).replace("-", "−");
}

export function number(value: number, maxDigits = 2) {
	return fixSpaces(
		new Intl.NumberFormat("fr-FR", { maximumFractionDigits: maxDigits }).format(
			value,
		),
	).replace("-", "−");
}

/** Ratio de 0 à 1 → « 61 % ». */
export function percent(ratio: number) {
	return fixSpaces(
		new Intl.NumberFormat("fr-FR", {
			style: "percent",
			maximumFractionDigits: 0,
		}).format(ratio),
	);
}

/** R multiple → « +2,00 R ». */
export function rMultiple(r: number) {
	return `${fixSpaces(
		new Intl.NumberFormat("fr-FR", {
			signDisplay: "exceptZero",
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		}).format(r),
	).replace("-", "−")} R`;
}

/** Jour AAAA-MM-JJ (sans fuseau) → objet Date à minuit local. */
export function parseDay(day: string) {
	const [y, m, d] = day.split("-").map(Number);
	return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Date → AAAA-MM-JJ en heure locale. */
export function toDayKey(date: Date) {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

/** « 28 nov. 2026 » (ou sans l'année). */
export function dayLabel(day: string, withYear = true) {
	return parseDay(day).toLocaleDateString("fr-FR", {
		day: "numeric",
		month: "short",
		...(withYear ? { year: "numeric" } : {}),
	});
}

/** « 28 nov. 2026, 14:30 ». */
export function dateTimeLabel(iso: string) {
	return new Date(iso).toLocaleString("fr-FR", {
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

export function timeLabel(iso: string) {
	return new Date(iso).toLocaleTimeString("fr-FR", {
		hour: "2-digit",
		minute: "2-digit",
	});
}

/** Valeur pour <input type="datetime-local"> en heure locale. */
export function toLocalInput(date: Date) {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${toDayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Nombre saisi à la française : « 1 234,5 » ou « 1234.5 ». Vide → null, invalide → NaN.
 */
export function parseDecimal(input: string) {
	const s = input
		.replace(/[\s  ]/g, "")
		.replace(",", ".")
		.replace("−", "-");
	if (s === "") return null;
	if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return Number.NaN;
	return Number(s);
}

/** Classe de couleur d'un résultat (le signe est toujours affiché en plus). */
export function pnlTone(value: number | null | undefined) {
	if (value === null || value === undefined || value === 0)
		return "text-muted-foreground";
	return value > 0 ? "text-gain" : "text-loss";
}
