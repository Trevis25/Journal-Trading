CREATE TABLE "weekly_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"week_start" date NOT NULL,
	"rating" integer,
	"went_well" text,
	"cost_me" text,
	"objective" text,
	"objective_kept" text,
	"next_objective" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_review_user_week_uq" ON "weekly_review" ("user_id","week_start");--> statement-breakpoint
ALTER TABLE "weekly_review" ADD CONSTRAINT "weekly_review_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;