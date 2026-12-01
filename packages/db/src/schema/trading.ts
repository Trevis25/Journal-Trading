import { defineRelationsPart } from "drizzle-orm";
import {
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

/** Compte de trading (broker, prop firm, démo…). */
export const tradingAccount = pgTable(
	"trading_account",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		broker: text("broker"),
		currency: text("currency").default("USD").notNull(),
		initialBalance: money("initial_balance").default("0").notNull(),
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
		...timestamps(),
	},
	(t) => [index("setup_user_idx").on(t.userId)],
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
		side: tradeSide("side").notNull(),
		status: tradeStatus("status").default("open").notNull(),
		openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
		closedAt: timestamp("closed_at", { withTimezone: true }),
		quantity: price("quantity").notNull(),
		entryPrice: price("entry_price").notNull(),
		exitPrice: price("exit_price"),
		stopLoss: price("stop_loss"),
		takeProfit: price("take_profit"),
		fees: money("fees").default("0").notNull(),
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
		...timestamps(),
	},
	(t) => [
		index("trade_user_opened_idx").on(t.userId, t.openedAt),
		index("trade_account_idx").on(t.accountId),
		index("trade_setup_idx").on(t.setupId),
	],
);

/** Pièces jointes d'un trade (captures de graphique) stockées en S3. */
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
	{ user, tradingAccount, setup, trade, tradeAttachment, tag, tradeTag },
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
