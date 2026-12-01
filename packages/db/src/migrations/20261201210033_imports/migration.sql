CREATE TYPE "trade_source" AS ENUM('manual', 'file', 'api');--> statement-breakpoint
CREATE TABLE "trade_import" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"account_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"format" text NOT NULL,
	"received" integer NOT NULL,
	"imported" integer NOT NULL,
	"duplicates" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "source" "trade_source" DEFAULT 'manual'::"trade_source" NOT NULL;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "import_id" uuid;--> statement-breakpoint
CREATE INDEX "trade_import_idx" ON "trade" ("import_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trade_account_external_uq" ON "trade" ("account_id","external_id");--> statement-breakpoint
CREATE INDEX "trade_import_user_idx" ON "trade_import" ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "trade" ADD CONSTRAINT "trade_import_id_trade_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "trade_import"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "trade_import" ADD CONSTRAINT "trade_import_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "trade_import" ADD CONSTRAINT "trade_import_account_id_trading_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "trading_account"("id") ON DELETE CASCADE;