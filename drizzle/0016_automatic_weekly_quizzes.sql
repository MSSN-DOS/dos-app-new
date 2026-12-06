CREATE TABLE "weekly_quiz_releases" (
	"course_id" integer NOT NULL,
	"week_start" date NOT NULL,
	"quiz_id" integer,
	"status" varchar(20) NOT NULL,
	"question_count" integer DEFAULT 0 NOT NULL,
	"pool_size" integer DEFAULT 0 NOT NULL,
	"current_week_count" integer DEFAULT 0 NOT NULL,
	"source_quiz_count" integer DEFAULT 0 NOT NULL,
	"message" varchar(500),
	"checked_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_quiz_releases_course_id_week_start_pk" PRIMARY KEY("course_id","week_start"),
	CONSTRAINT "weekly_quiz_releases_status_check" CHECK ("weekly_quiz_releases"."status" in ('manual', 'generated', 'fallback', 'missing', 'error', 'pending'))
);
--> statement-breakpoint
ALTER TABLE "weekly_quiz_releases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD COLUMN "selected_question_ids" jsonb;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "automatic_weekly" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "published_at" timestamp;--> statement-breakpoint
ALTER TABLE "weekly_quiz_releases" ADD CONSTRAINT "weekly_quiz_releases_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_quiz_releases" ADD CONSTRAINT "weekly_quiz_releases_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "weekly_quiz_releases_deny_public" ON "weekly_quiz_releases" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);