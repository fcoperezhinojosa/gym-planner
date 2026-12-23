CREATE TABLE "wellbeing_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	"status" text DEFAULT 'good' NOT NULL,
	"energy" integer,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"severity" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wellbeing_logs" ADD CONSTRAINT "wellbeing_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wellbeing_logs_user_date_idx" ON "wellbeing_logs" USING btree ("user_id","date");