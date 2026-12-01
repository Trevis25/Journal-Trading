import {
	boolean,
	index,
	jsonb,
	pgEnum,
	pgTable,
	text,
	uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./_common";
import { user } from "./auth";
import { tradingAccount } from "./trading";

/**
 * Types de règles personnelles, vérifiables sans IA à partir des trades.
 * Le détail des valeurs de chaque type est dans packages/api/src/rules.ts.
 */
export const ruleType = pgEnum("rule_type", [
	"max_trades_per_day",
	"max_consecutive_losses",
	"max_daily_loss",
	"cooldown_after_loss",
	"trading_window",
	"require_stop",
	"avoid_emotions",
]);

/**
 * Règle personnelle du trader (« stop après 2 pertes »…). Données structurées
 * (type + valeurs) : l'app les vérifie, et une IA pourra plus tard les lire et en proposer.
 * Les alertes ne sont pas stockées : elles sont recalculées à partir des trades,
 * donc toujours justes même après la modification d'un trade.
 */
export const rule = pgTable(
	"rule",
	{
		id: id(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** Null : la règle vaut pour chaque compte. */
		accountId: uuid("account_id").references(() => tradingAccount.id, {
			onDelete: "cascade",
		}),
		type: ruleType("type").notNull(),
		params: jsonb("params").$type<Record<string, unknown>>().notNull(),
		active: boolean("active").default(true).notNull(),
		...timestamps(),
	},
	(t) => [index("rule_user_idx").on(t.userId)],
);
