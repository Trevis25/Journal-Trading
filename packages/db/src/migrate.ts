/**
 * Applique les migrations SQL versionnées (src/migrations) sur DATABASE_URL.
 * Utilisé en production (service `migrate` du docker-compose) ; en local,
 * `bun run db:migrate` (drizzle-kit) fait la même chose.
 */
import "varlock/auto-load";

import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { ENV } from "./env";

const db = drizzle(ENV.DATABASE_URL);
const migrationsFolder = fileURLToPath(
	new URL("./migrations", import.meta.url),
);

await migrate(db, { migrationsFolder });
console.log("Migrations appliquées.");
await db.$client.end();
