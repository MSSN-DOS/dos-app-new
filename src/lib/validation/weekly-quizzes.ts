import { z } from "zod";
export const weeklyQuizRunSchema = z.object({
  courseId: z.number().int().positive().optional(),
});
export type WeeklyReleaseStatus =
  "manual" | "generated" | "fallback" | "missing" | "error" | "pending";
export interface WeeklyCourseReadiness {
  courseId: number;
  courseCode: string;
  courseTitle: string;
  status: WeeklyReleaseStatus;
  quizId: number | null;
  questionCount: number;
  poolSize: number;
  currentWeekCount: number;
  sourceQuizCount: number;
  draftQuizCount: number;
  message: string | null;
}
