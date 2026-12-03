import type { AppRouter } from "@journal-trading/api/routers/index";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";

type Outputs = inferRouterOutputs<AppRouter>;
type Inputs = inferRouterInputs<AppRouter>;

export type Account = Outputs["accounts"]["list"][number];
export type TradeRow = Outputs["trades"]["list"]["items"][number];
export type TradeDetail = Outputs["trades"]["get"];
export type TradeInput = Inputs["trades"]["create"];
export type AccountInput = Inputs["accounts"]["create"];
export type Scope = Inputs["stats"]["dashboard"]["scope"];
export type Period = Inputs["stats"]["dashboard"]["period"];
export type DashboardStats = Outputs["stats"]["dashboard"];
export type PropStatusRow = Outputs["accounts"]["prop"][number];
export type PropRules = NonNullable<AccountInput["propRules"]>;
export type SetupRow = Outputs["setups"]["list"][number];
export type SetupOption = Outputs["setups"]["options"][number];
export type SetupInput = Inputs["setups"]["create"];
export type InsightsData = Outputs["stats"]["insights"];
export type WeekReviewData = Outputs["review"]["week"];

export const ACCOUNT_KINDS: { value: AccountInput["kind"]; label: string }[] = [
	{ value: "personal", label: "Compte perso" },
	{ value: "prop_challenge", label: "Challenge prop firm" },
	{ value: "prop_funded", label: "Compte financé" },
	{ value: "demo", label: "Démo" },
];

export const kindLabel = (kind: string) =>
	ACCOUNT_KINDS.find((k) => k.value === kind)?.label ?? kind;

export const CURRENCIES: AccountInput["currency"][] = [
	"USD",
	"EUR",
	"GBP",
	"CHF",
	"CAD",
	"AUD",
	"JPY",
];

export const ASSET_CLASSES: {
	value: NonNullable<TradeInput["assetClass"]>;
	label: string;
}[] = [
	{ value: "forex", label: "Forex" },
	{ value: "indices", label: "Indices" },
	{ value: "crypto", label: "Crypto" },
	{ value: "stocks", label: "Actions" },
	{ value: "commodities", label: "Matières premières" },
	{ value: "futures", label: "Futures" },
	{ value: "options", label: "Options" },
];

export const SIDES: { value: TradeInput["side"]; label: string }[] = [
	{ value: "long", label: "Long (achat)" },
	{ value: "short", label: "Short (vente)" },
];

/** Fuseau horaire du navigateur : les jours du calendrier sont ceux du trader. */
export function browserTimezone() {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris";
	} catch {
		return "Europe/Paris";
	}
}

/** Choix de périmètre des stats : « tous les comptes » par devise, puis chaque compte. */
export type ScopeOption = {
	key: string;
	label: string;
	scope: Scope;
	currency: string;
};

export function scopeOptions(accounts: Account[]): ScopeOption[] {
	const currencies = [...new Set(accounts.map((a) => a.currency))];
	const all = currencies.map((currency) => ({
		key: `currency:${currency}`,
		label:
			currencies.length > 1
				? `Tous les comptes en ${currency}`
				: "Tous les comptes",
		scope: { currency } as Scope,
		currency,
	}));
	const single = accounts.map((a) => ({
		key: `account:${a.id}`,
		label: a.archived ? `${a.name} (archivé)` : a.name,
		scope: { accountId: a.id },
		currency: a.currency,
	}));
	return [...all, ...single];
}

/** Lecture et écriture sûres du stockage local (absent en navigation privée). */
export const storage = {
	get(key: string) {
		try {
			return window.localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	set(key: string, value: string) {
		try {
			window.localStorage.setItem(key, value);
		} catch {
			// préférence non mémorisée, sans conséquence
		}
	},
};
