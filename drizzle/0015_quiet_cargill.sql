CREATE TABLE "academic_sessions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "academic_sessions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"label" text NOT NULL,
	"harmattan_start" date NOT NULL,
	"harmattan_end" date NOT NULL,
	"rain_start" date NOT NULL,
	"rain_end" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "academic_sessions_label_key" UNIQUE("label"),
	CONSTRAINT "academic_sessions_label_format" CHECK (label ~ '^[0-9]{4}/[0-9]{2}$'),
	CONSTRAINT "academic_sessions_dates_ordered" CHECK (harmattan_start < harmattan_end
        AND harmattan_end < rain_start
        AND rain_start < rain_end)
);
--> statement-breakpoint
ALTER TABLE "academic_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "session_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "semester_settings" ADD COLUMN "manual_override_session_id" integer;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_session_id_academic_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."academic_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semester_settings" ADD CONSTRAINT "semester_settings_manual_override_session_id_academic_sessions_id_fk" FOREIGN KEY ("manual_override_session_id") REFERENCES "public"."academic_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semester_settings" ADD CONSTRAINT "semester_settings_override_pair" CHECK ((mode = 'manual' AND manual_override IS NOT NULL AND manual_override_session_id IS NOT NULL)
        OR (mode = 'auto' AND manual_override IS NULL AND manual_override_session_id IS NULL));--> statement-breakpoint
CREATE POLICY "academic_sessions_deny_public" ON "academic_sessions" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);