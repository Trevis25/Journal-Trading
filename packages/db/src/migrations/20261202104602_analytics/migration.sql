CREATE TABLE "funnel_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"user_id" text,
	"path" text,
	"source" text,
	"device" text,
	"props" jsonb DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE INDEX "funnel_event_at_idx" ON "funnel_event" ("at");--> statement-breakpoint
CREATE INDEX "funnel_event_name_at_idx" ON "funnel_event" ("name","at");--> statement-breakpoint
CREATE INDEX "funnel_event_user_idx" ON "funnel_event" ("user_id","at");--> statement-breakpoint
ALTER TABLE "funnel_event" ADD CONSTRAINT "funnel_event_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;