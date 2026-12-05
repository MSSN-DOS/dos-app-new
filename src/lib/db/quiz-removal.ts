import { and, eq, isNotNull, sql } from "drizzle-orm";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { getDb, type Db } from "@/lib/db";
import { quizAttempts, quizzes, weeklyQuizReleases } from "@/lib/db/schema";
import { recomputeWeeklyScores } from "@/lib/scoring/apply-release";
import type { QuizRemovalInput } from "@/lib/validation/quiz-removal";

type Reader = Pick<Db, "select">;
async function findQuiz(db: Reader, id: number, lock = false) {
  const query = db.select().from(quizzes).where(eq(quizzes.id, id)).limit(1);
  const [quiz] = await (lock ? query.for("update") : query);
  if (!quiz) throw new QuizAuthoringError(404, "Quiz not found");
  return quiz;
}

export async function quizRemovalImpact(id: number) {
  const db = getDb();
  const quiz = await findQuiz(db, id);
  const [counts] = await db
    .select({
      attempts: sql<number>`count(*)::int`,
      students: sql<number>`count(distinct ${quizAttempts.userId})::int`,
      released: sql<number>`count(*) filter (where ${quizAttempts.releasedAt} is not null)::int`,
    })
    .from(quizAttempts)
    .where(eq(quizAttempts.quizId, id))
    .orderBy(sql`1`);
  // Historical snapshots clone source content. Older releases did not retain a
  // source-id map, so we explicitly promise retention rather than a guessed count.
  return {
    id: quiz.id,
    title: quiz.title,
    revision: quiz.builderRevision,
    removedAt: quiz.removedAt,
    excludedFromScoring: quiz.excludedFromScoring,
    isTest: quiz.isTest,
    weekStart: quiz.weekStart,
    attempts: Number(counts?.attempts ?? 0),
    students: Number(counts?.students ?? 0),
    released: Number(counts?.released ?? 0),
    audit: quiz.lifecycleAudit,
    snapshotsPreserved: true,
  };
}

export async function changeQuizRemoval(
  id: number,
  actorId: number,
  input: QuizRemovalInput,
) {
  return getDb().transaction(async (tx) => {
    // Same course lock order as publication/generation, then row lock, then score
    // week lock. Also serializes removal with source generation for this course.
    const before = await findQuiz(tx, id);
    if (before.courseId !== null)
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('dos-weekly-quiz'), ${before.courseId})`,
      );
    const quiz = await findQuiz(tx, id, true);
    if (input.revision !== quiz.builderRevision)
      throw new QuizAuthoringError(
        409,
        "This quiz changed. Reload its impact before confirming.",
      );
    if (input.title !== quiz.title.trim())
      throw new QuizAuthoringError(409, "The title you typed does not match this quiz");
    if (input.action === "restore" ? !quiz.removedAt : Boolean(quiz.removedAt))
      throw new QuizAuthoringError(
        409,
        input.action === "restore"
          ? "This quiz is not removed"
          : "This quiz is already removed",
      );
    const now = new Date();
    const excluded =
      input.action === "remove"
        ? true
        : input.action === "restore"
          ? quiz.isTest
          : quiz.excludedFromScoring;
    const audit = [
      ...quiz.lifecycleAudit,
      {
        action: input.action,
        actorId,
        reason: input.reason,
        at: now.toISOString(),
        excludedBefore: quiz.excludedFromScoring,
        excludedAfter: excluded,
      },
    ];
    await tx
      .update(quizzes)
      .set({
        status: "draft",
        unpublishedAt: now,
        removedAt: input.action === "remove" ? now : null,
        removalReason: input.action === "remove" ? input.reason : null,
        excludedFromScoring: excluded,
        lifecycleAudit: audit,
        builderRevision: sql`${quizzes.builderRevision} + 1`,
      })
      .where(eq(quizzes.id, id));
    // Never delete questions, images, answers, attempts, best scores or frozen pools.
    // Restored quizzes stay unpublished; score eligibility is restored immediately.
    let recomputed = null;
    if (quiz.weekStart && excluded !== quiz.excludedFromScoring) {
      const affected = await tx
        .select({ userId: quizAttempts.userId })
        .from(quizAttempts)
        .where(and(eq(quizAttempts.quizId, id), isNotNull(quizAttempts.releasedAt)))
        .orderBy(quizAttempts.userId);
      recomputed = await recomputeWeeklyScores(
        tx,
        [...new Set(affected.map((row) => row.userId))],
        quiz.weekStart,
      );
    }
    if (quiz.automaticWeekly)
      await tx
        .update(weeklyQuizReleases)
        .set({
          status: "error",
          message:
            "This weekend quiz is unavailable. Review its removal history before republishing.",
          checkedAt: now,
        })
        .where(eq(weeklyQuizReleases.quizId, id));
    return { action: input.action, recomputed };
  });
}
