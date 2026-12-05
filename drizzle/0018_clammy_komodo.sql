ALTER TABLE "quizzes" ADD COLUMN "removed_at" timestamp;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "removal_reason" text;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "excluded_from_scoring" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "lifecycle_audit" jsonb DEFAULT '[]'::jsonb NOT NULL;