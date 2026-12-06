import { asc, desc } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { academicSessions } from "@/lib/db/schema/academic-sessions";
import { semesterSettings } from "@/lib/db/schema/semester";
import { resolveSemesterForDate, type SemesterName } from "./calendar";

// Single active-semester resolver (DESIGN.md §8). Every query scoped "to the
// active semester" must call this — never re-derive it inline from new Date().
export async function getActiveSemester(
  db: Db,
  now: Date = new Date(),
): Promise<SemesterName> {
  const rows = await db
    .select({
      mode: semesterSettings.mode,
      manualOverride: semesterSettings.manualOverride,
    })
    .from(semesterSettings)
    .orderBy(asc(semesterSettings.id))
    .limit(1);

  const settings = rows[0];
  if (settings?.mode === "manual" && settings.manualOverride) {
    return settings.manualOverride;
  }
  const calendars = await db
    .select({
      harmattanStart: academicSessions.harmattanStart,
      harmattanEnd: academicSessions.harmattanEnd,
      rainStart: academicSessions.rainStart,
      rainEnd: academicSessions.rainEnd,
    })
    .from(academicSessions)
    .orderBy(desc(academicSessions.harmattanStart))
    .limit(100);
  const watDay = new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10);
  const configured = calendars.find(
    (calendar) =>
      typeof calendar.harmattanStart === "string" &&
      calendar.harmattanStart <= watDay &&
      typeof calendar.harmattanEnd === "string" &&
      typeof calendar.rainStart === "string" &&
      typeof calendar.rainEnd === "string",
  );
  // Historical calendar is only a bootstrap fallback when no started session exists.
  return resolveSemesterForDate(now, configured);
}
