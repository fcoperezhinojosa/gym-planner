CREATE TABLE "body_composition_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	"weight_kg" real,
	"body_fat_pct" real,
	"muscle_mass_kg" real,
	"muscle_pct" real,
	"body_water_pct" real,
	"visceral_fat" real,
	"bone_mass_kg" real,
	"bmr_kcal" integer,
	"metabolic_age" integer,
	"bmi" real,
	"protein_pct" real,
	"subcutaneous_fat_pct" real,
	"extra_metrics_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "health_protocols" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'supplement' NOT NULL,
	"dosage" text,
	"schedule" text,
	"start_date" date NOT NULL,
	"end_date" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lab_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	"title" text NOT NULL,
	"lab_name" text,
	"markers_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"notes" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "body_composition_logs" ADD CONSTRAINT "body_composition_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_protocols" ADD CONSTRAINT "health_protocols_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "body_composition_logs_user_date_idx" ON "body_composition_logs" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "health_protocols_user_start_idx" ON "health_protocols" USING btree ("user_id","start_date");--> statement-breakpoint
CREATE INDEX "health_protocols_user_end_idx" ON "health_protocols" USING btree ("user_id","end_date");--> statement-breakpoint
CREATE INDEX "lab_results_user_date_idx" ON "lab_results" USING btree ("user_id","date");