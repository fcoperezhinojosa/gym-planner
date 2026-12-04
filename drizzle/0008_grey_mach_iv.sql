ALTER TABLE "users" ADD COLUMN "workout_reminder_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workout_reminder_hour" integer DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workout_reminder_minute" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workout_reminder_tone" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workout_reminder_last_sent_date" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "workout_reminder_last_msg_idx" integer;