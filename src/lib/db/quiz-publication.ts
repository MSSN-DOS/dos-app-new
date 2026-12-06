import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { quizzes } from "@/lib/db/schema";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";

type Publication = {
  id: number;
  quizType: string;
  courseId: number | null;
  weekStart: string | null;
  automaticWeekly?: boolean;
};
/** Acquire before any row writes, matching the generator's advisory-first lock order. */
export async function guardCoursePublication(
  db: Pick<Db, "execute" | "select">,
  quiz: Publication,
) {
  if (quiz.quizType !== "course" || quiz.courseId == null || !quiz.weekStart) return;
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtext('dos-weekly-quiz'), ${quiz.courseId})`,
  );
  const [conflict] = await db
    .select({ id: quizzes.id })
    .from(quizzes)
    .where(
      and(
        eq(quizzes.courseId, quiz.courseId),
        eq(quizzes.weekStart, quiz.weekStart),
        eq(quizzes.quizType, "course"),
        eq(quizzes.status, "published"),
        eq(quizzes.automaticWeekly, !Boolean(quiz.automaticWeekly)),
        ne(quizzes.id, quiz.id),
      ),
    )
    .limit(1);
  if (conflict)
    throw new QuizAuthoringError(
      409,
      quiz.automaticWeekly
        ? "A manual Course Quiz is already published for this course and week. Unpublish it before restoring the automatic quiz."
        : "An automatic Course Quiz is already published for this course and week. Unpublish it before publishing this replacement.",
    );
}
