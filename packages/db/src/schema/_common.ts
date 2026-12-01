import { timestamp, uuid } from "drizzle-orm/pg-core";

/** Clé primaire UUID générée par Postgres. */
export const id = () => uuid("id").primaryKey().defaultRandom();

/** Colonnes created_at / updated_at communes à toutes les tables métier. */
export const timestamps = () => ({
	createdAt: timestamp("created_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => /* @__PURE__ */ new Date())
		.notNull(),
});
