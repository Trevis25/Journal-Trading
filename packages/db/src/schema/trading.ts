import { defineRelationsPart } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./_common";
import { user } from "./auth";

const price = (name: string) => numeric(name, { precision: 20, scale: 8 });
const money = (name: string) => numeric(name, { precision: 20, scale: 2 });

export const tradeSide = pgEnum("trade_side", ["long", "short"]);
export const tradeStatus = pgEnum("trade_status", [
	"open",
	"closed",
	"canceled",
]);
export const assetClass = pgEnum("asset_class", [
	"forex",
	"futures",
	"stocks",
	"crypto",
	"options",
	"indices",
	"commodities",
]);
/** Émotion dominante juste avant d'entrer (check-in du trade). */
export const emotionBefore = pgEnum("emotion_before", [
	"calm",
	"confident",
	"neutral",
	"bored",
	"fear",
	"greed",
	"fomo",
	"revenge",
]);
/** Ressenti après la sortie (informatif, hors score). */
export const emotionAfter = pgEnum("emotion_after", [
	"satisfied",
	"relieved",
	"indifferent",
	"frustrated",
	"angry",
]);

/** Provenance d'un trade : saisi à la main, importé d'un fichier, ou d'une API (plus tard). */
export const tradeSource = pgEnum("trade_source", ["manual", "file", "api"]);

/** Nature du compte : perso, prop firm (challenge ou financé) ou démo. */
export const accountKind = pgEnum("account_kind", [
	"personal",
	"prop_challenge",
	"prop_funded",
	"demo",
]);

/** Compte de trading (broker, prop firm, démo…). */
export const tradingAccount = pgTable(
	"trading_account",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		kind: accountKind("kind").default("personal").notNull(),
		/** Broker ou prop firm (texte libre : « FTMO », « IC Markets »…). */
		broker: text("broker"),
		currency: text("currency").default("USD").notNull(),
		initialBalance: money("initial_balance").default("0").notNull(),
		/**
		 * Règles de la prop firm (challenge ou financé), recopiées par le trader.
		 * Forme validée par packages/api/src/prop.ts (propRulesSchema). Null = pas de suivi.
		 */
		propRules: jsonb("prop_rules").$type<{
			profitTarget: { value: number; unit: "pct" | "amount" } | null;
			dailyLoss: { value: number; unit: "pct" | "amount" } | null;
			maxLoss: { value: number; unit: "pct" | "amount" } | null;
			maxLossMode: "static" | "trailing";
			minDays: number | null;
			consistency: number | null;
		}>(),
		archivedAt: timestamp("archived_at", { withTimezone: true }),
		...timestamps(),
	},
	(t) => [index("trading_account_user_idx").on(t.userId)],
);

/** Setup / playbook : une stratégie avec ses règles. */
export const setup = pgTable(
	"setup",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		description: text("description"),
		/** Liste de règles d'entrée et de sortie, cochées trade par trade. */
		rules: jsonb("rules")
			.$type<{ id: string; label: string }[]>()
			.default([])
			.notNull(),
		/** Archivée : n'est plus proposée à la saisie, ses statistiques restent. */
		archivedAt: timestamp("archived_at", { withTimezone: true }),
		...timestamps(),
	},
	(t) => [index("setup_user_idx").on(t.userId)],
);

/** Un import de fichier (relevé MetaTrader, cTrader, CSV…), pour l'historique et l'annulation. */
export const tradeImport = pgTable(
	"trade_import",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accountId: uuid("account_id")
			.notNull()
			.references(() => tradingAccount.id, { onDelete: "cascade" }),
		fileName: text("file_name").notNull(),
		/** Format reconnu : mt4, mt5, ctrader, csv… */
		format: text("format").notNull(),
		/** Trades envoyés, ajoutés, déjà présents (doublons ignorés). */
		received: integer("received").notNull(),
		imported: integer("imported").notNull(),
		duplicates: integer("duplicates").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [index("trade_import_user_idx").on(t.userId, t.createdAt)],
);

export const trade = pgTable(
	"trade",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accountId: uuid("account_id")
			.notNull()
			.references(() => tradingAccount.id, { onDelete: "cascade" }),
		setupId: uuid("setup_id").references(() => setup.id, {
			onDelete: "set null",
		}),
		symbol: text("symbol").notNull(),
		assetClass: assetClass("asset_class"),
		source: tradeSource("source").default("manual").notNull(),
		/** Identifiant d'origine (ticket, n° de position…) : empêche d'importer deux fois le même trade. */
		externalId: text("external_id"),
		importId: uuid("import_id").references(() => tradeImport.id, {
			onDelete: "set null",
		}),
		side: tradeSide("side").notNull(),
		status: tradeStatus("status").default("open").notNull(),
		openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
		closedAt: timestamp("closed_at", { withTimezone: true }),
		/** Taille de position (lots, contrats, unités). Facultative en saisie manuelle. */
		quantity: price("quantity"),
		entryPrice: price("entry_price"),
		exitPrice: price("exit_price"),
		stopLoss: price("stop_loss"),
		takeProfit: price("take_profit"),
		/** Commissions et swaps, déjà déduits de pnl. */
		fees: money("fees").default("0").notNull(),
		/** Résultat net (après frais) dans la devise du compte. Null tant que le trade est ouvert. */
		pnl: money("pnl"),
		/** Résultat exprimé en multiples du risque initial. */
		rMultiple: numeric("r_multiple", { precision: 10, scale: 2 }),
		/** Note de qualité d'exécution donnée par l'utilisateur, de 1 à 5. */
		rating: integer("rating"),
		/** Règles du setup respectées : identifiants issus de setup.rules. */
		rulesFollowed: jsonb("rules_followed")
			.$type<string[]>()
			.default([])
			.notNull(),
		notes: text("notes"),

		// Check-in émotionnel et discipline (null = pas répondu).
		emotionBefore: emotionBefore("emotion_before"),
		emotionAfter: emotionAfter("emotion_after"),
		/** Intensité de l'émotion avant le trade, de 1 (faible) à 5 (forte). */
		emotionIntensity: integer("emotion_intensity"),
		followedPlan: boolean("followed_plan"),
		stopPlaced: boolean("stop_placed"),
		sizeRespected: boolean("size_respected"),
		exitAsPlanned: boolean("exit_as_planned"),

		// Score de comportement (packages/api/src/score.ts), recalculé à chaque enregistrement.
		/** Total sur 100. Null tant que le check-in n'est pas fait. */
		score: integer("score"),
		scoreDiscipline: integer("score_discipline"),
		scorePsychology: integer("score_psychology"),
		scoreExecution: integer("score_execution"),
		...timestamps(),
	},
	(t) => [
		index("trade_user_opened_idx").on(t.userId, t.openedAt),
		index("trade_account_idx").on(t.accountId),
		index("trade_setup_idx").on(t.setupId),
		index("trade_import_idx").on(t.importId),
		// Les NULL ne se gênent pas entre eux : seuls les trades importés sont concernés.
		uniqueIndex("trade_account_external_uq").on(t.accountId, t.externalId),
	],
);

/** Captures d'écran d'un trade, fichiers stockés sur le disque du serveur (UPLOAD_DIR). */
export const tradeAttachment = pgTable(
	"trade_attachment",
	{
		id: id(),
		tradeId: uuid("trade_id")
			.notNull()
			.references(() => trade.id, { onDelete: "cascade" }),
		storageKey: text("storage_key").notNull(),
		contentType: text("content_type").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [index("trade_attachment_trade_idx").on(t.tradeId)],
);

export const tag = pgTable(
	"tag",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		color: text("color"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [uniqueIndex("tag_user_name_uq").on(t.userId, t.name)],
);

export const tradeTag = pgTable(
	"trade_tag",
	{
		tradeId: uuid("trade_id")
			.notNull()
			.references(() => trade.id, { onDelete: "cascade" }),
		tagId: uuid("tag_id")
			.notNull()
			.references(() => tag.id, { onDelete: "cascade" }),
	},
	(t) => [primaryKey({ columns: [t.tradeId, t.tagId] })],
);

export const tradingRelations = defineRelationsPart(
	{
		user,
		tradingAccount,
		setup,
		trade,
		tradeImport,
		tradeAttachment,
		tag,
		tradeTag,
	},
	(r) => ({
		tradingAccount: {
			user: r.one.user({ from: r.tradingAccount.userId, to: r.user.id }),
			trades: r.many.trade({
				from: r.tradingAccount.id,
				to: r.trade.accountId,
			}),
		},
		setup: {
			trades: r.many.trade({ from: r.setup.id, to: r.trade.setupId }),
		},
		trade: {
			account: r.one.tradingAccount({
				from: r.trade.accountId,
				to: r.tradingAccount.id,
			}),
			setup: r.one.setup({ from: r.trade.setupId, to: r.setup.id }),
			attachments: r.many.tradeAttachment({
				from: r.trade.id,
				to: r.tradeAttachment.tradeId,
			}),
			tags: r.many.tag({
				from: r.trade.id.through(r.tradeTag.tradeId),
				to: r.tag.id.through(r.tradeTag.tagId),
			}),
		},
		tradeAttachment: {
			trade: r.one.trade({ from: r.tradeAttachment.tradeId, to: r.trade.id }),
		},
	}),
);
