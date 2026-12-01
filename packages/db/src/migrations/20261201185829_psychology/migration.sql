CREATE TYPE "emotion_after" AS ENUM('satisfied', 'relieved', 'indifferent', 'frustrated', 'angry');--> statement-breakpoint
CREATE TYPE "emotion_before" AS ENUM('calm', 'confident', 'neutral', 'bored', 'fear', 'greed', 'fomo', 'revenge');--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "emotion_before" "emotion_before";--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "emotion_after" "emotion_after";--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "emotion_intensity" integer;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "followed_plan" boolean;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "stop_placed" boolean;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "size_respected" boolean;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "exit_as_planned" boolean;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "score" integer;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "score_discipline" integer;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "score_psychology" integer;--> statement-breakpoint
ALTER TABLE "trade" ADD COLUMN "score_execution" integer;