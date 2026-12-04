import { pgTable, check, date, integer, text, timestamp, unique } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { denyPublicPolicy } from "./rls";

/** One academic year, containing a Harmattan and a Rain semester. */
export const academicSessions = pgTable(
  "academic_sessions",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    label: text("label").notNull(), // e.g. "2026/27"
    harmattanStart: date("harmattan_start").notNull(),
    harmattanEnd: date("harmattan_end").notNull(),
    rainStart: date("rain_start").notNull(),
    rainEnd: date("rain_end").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    unique("academic_sessions_label_key").on(t.label),
    check("academic_sessions_label_format", sql`label ~ '^[0-9]{4}/[0-9]{2}$'`),
    check(
      "academic_sessions_dates_ordered",
      sql`harmattan_start < harmattan_end
        AND harmattan_end < rain_start
        AND rain_start < rain_end`,
    ),
    denyPublicPolicy("academic_sessions"),
  ],
).enableRLS();

export type AcademicSessionRow = typeof academicSessions.$inferSelect;
