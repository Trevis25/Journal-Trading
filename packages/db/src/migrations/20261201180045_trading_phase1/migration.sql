CREATE TYPE "account_kind" AS ENUM('personal', 'prop_challenge', 'prop_funded', 'demo');--> statement-breakpoint
ALTER TABLE "trading_account" ADD COLUMN "kind" "account_kind" DEFAULT 'personal'::"account_kind" NOT NULL;--> statement-breakpoint
ALTER TABLE "trade" ALTER COLUMN "quantity" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "trade" ALTER COLUMN "entry_price" DROP NOT NULL;