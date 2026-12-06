import {
  check,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { courses } from "./courses";
import { quizzes } from "./quizzes";
import { denyPublicPolicy } from "./rls";

export const weeklyQuizReleases = pgTable(
  "weekly_quiz_releases",
  {
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    weekStart: date("week_start").notNull(),
    quizId: integer("quiz_id").references(() => quizzes.id, { onDelete: "set null" }),
    status: varchar("status", { length: 20 }).notNull(),
    questionCount: integer("question_count").notNull().default(0),
    poolSize: integer("pool_size").notNull().default(0),
    selectionMetadata: jsonb("selection_metadata").$type<{
      policy: "cumulative-course-first";
      courseQuestionIds: number[];
      topicIds: number[];
    }>(),
    currentWeekCount: integer("current_week_count").notNull().default(0),
    sourceQuizCount: integer("source_quiz_count").notNull().default(0),
    message: varchar("message", { length: 500 }),
    checkedAt: timestamp("checked_at", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.weekStart] }),
    check(
      "weekly_quiz_releases_status_check",
      sql`${table.status} in ('manual', 'generated', 'fallback', 'missing', 'error', 'pending')`,
    ),
    denyPublicPolicy("weekly_quiz_releases"),
  ],
).enableRLS();
