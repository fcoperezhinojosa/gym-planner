CREATE TABLE "product_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"event" text NOT NULL,
	"props_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_onboarding" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"goal_type" text DEFAULT 'recomp' NOT NULL,
	"experience_level" text DEFAULT 'beginner' NOT NULL,
	"gym_days_per_week" integer DEFAULT 3 NOT NULL,
	"selected_weekdays" integer[] DEFAULT '{}' NOT NULL,
	"extra_activity_days_per_week" integer DEFAULT 0 NOT NULL,
	"extra_activity_type" text,
	"assigned_template_key" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_sec" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_events" ADD CONSTRAINT "product_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_onboarding" ADD CONSTRAINT "user_onboarding_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_events_event_created_idx" ON "product_events" USING btree ("event","created_at");--> statement-breakpoint
CREATE INDEX "product_events_user_event_idx" ON "product_events" USING btree ("user_id","event");--> statement-breakpoint
CREATE INDEX "product_events_created_idx" ON "product_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "user_onboarding_status_idx" ON "user_onboarding" USING btree ("status");--> statement-breakpoint
CREATE INDEX "user_onboarding_template_idx" ON "user_onboarding" USING btree ("assigned_template_key");--> statement-breakpoint
INSERT INTO "user_onboarding" ("user_id", "version", "status", "goal_type", "experience_level", "gym_days_per_week", "completed_at", "updated_at")
SELECT u."id", 1, 'legacy', COALESCE(g."goal_type", 'recomp'), 'intermediate', 3, u."created_at", u."created_at"
FROM "users" u
LEFT JOIN "user_goals" g ON g."user_id" = u."id"
ON CONFLICT ("user_id") DO NOTHING;