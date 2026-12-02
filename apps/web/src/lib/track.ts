/**
 * Suivi du parcours, côté navigateur. Aucun cookie ni identifiant n'est créé :
 * avant l'inscription on compte de façon anonyme, après on s'appuie sur la
 * session du compte. Les envois partent en arrière-plan et ne bloquent jamais.
 */

const SERVER = (process.env.NEXT_PUBLIC_SERVER_URL ?? "").replace(/\/$/, "");

export type TrackProps = Record<string, string | number | boolean>;

export function track(name: string, props?: TrackProps, source?: string) {
	if (typeof window === "undefined") return;
	try {
		void fetch(`${SERVER}/api/parcours`, {
			method: "POST",
			// text/plain : pas de requête préalable, et l'envoi part même si la page se ferme.
			headers: { "Content-Type": "text/plain;charset=UTF-8" },
			body: JSON.stringify({
				name,
				path: window.location.pathname,
				source,
				props,
			}),
			credentials: "include",
			keepalive: true,
		}).catch(() => {});
	} catch {
		// Le suivi ne doit jamais gêner la navigation.
	}
}

const KNOWN: [RegExp, string][] = [
	[/(^|\.)google\./, "google"],
	[/(^|\.)bing\.com$/, "bing"],
	[/duckduckgo\.com$/, "duckduckgo"],
	[/instagram\.com$/, "instagram"],
	[/(facebook\.com|fb\.com|fb\.me)$/, "facebook"],
	[/tiktok\.com$/, "tiktok"],
	[/(youtube\.com|youtu\.be)$/, "youtube"],
	[/(^t\.co$|twitter\.com$|(^|\.)x\.com$)/, "x"],
	[/(linkedin\.com|lnkd\.in)$/, "linkedin"],
	[/reddit\.com$/, "reddit"],
	[/discord\.(com|gg)$/, "discord"],
	[/(^t\.me$|telegram\.)/, "telegram"],
	[/whatsapp\.com$/, "whatsapp"],
];

/**
 * Provenance du visiteur : ?src=, ?utm_source= ou ?ref= dans l'adresse, sinon le
 * site d'où il vient (Google, Instagram…), sinon « direct ».
 */
export function getSource() {
	if (typeof window === "undefined") return "direct";
	const params = new URLSearchParams(window.location.search);
	const explicit =
		params.get("src") ?? params.get("utm_source") ?? params.get("ref");
	if (explicit) return explicit.toLowerCase().slice(0, 40);
	if (!document.referrer) return "direct";
	try {
		const host = new URL(document.referrer).hostname
			.toLowerCase()
			.replace(/^(www|m|l|lm)\./, "");
		if (host === window.location.hostname) return "direct";
		return KNOWN.find(([re]) => re.test(host))?.[1] ?? host.slice(0, 40);
	} catch {
		return "direct";
	}
}

/** Ajoute la provenance à une adresse interne (pour la retrouver à l'inscription). */
export function withSource(href: string, source: string | null) {
	if (!source || source === "direct") return href;
	return `${href}${href.includes("?") ? "&" : "?"}src=${encodeURIComponent(source)}`;
}
