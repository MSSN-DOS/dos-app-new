import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";

import type { Db } from "@/lib/db";
import {
  bestScores,
  cgpaRecords,
  postUtmeScores,
  quizAttempts,
  quizzes,
} from "@/lib/db/schema";
import { computeCgpa } from "./cgpa";
import { computePostUtme } from "./post-utme";

export interface RecomputeResult {
  /** Distinct users whose cgpa_records row was written for this week. */
  cgpaUsers: number;
  /** Distinct users whose post_utme_scores row was written for this week. */
  postUtmeUsers: number;
}

/**
 * Recompute weekly CGPA and Post-UTME for the given users for one week_start,
 * after a score release (DESIGN.md §5). Runs synchronously inside the release
 * request so the API response can confirm both the release and the recompute.
 *
 * Only the highest released, graded attempt per quiz contributes. A newer held
 * personal best must never affect CGPA or Post-UTME before its own release.
 * Visibility scoping is not re-checked here: best_scores rows only exist for
 * quizzes the user could already access when they attempted (enforced at
 * attempt time), so every eligible row is inherently in-scope for its owner.
 */
export async function recomputeWeeklyScores(
  db: Pick<Db, "select" | "insert" | "delete" | "execute">,
  userIds: number[],
  weekStart: string,
): Promise<RecomputeResult> {
  if (userIds.length === 0) {
    return { cgpaUsers: 0, postUtmeUsers: 0 };
  }

  // Serialize all release/removal/restore recomputations for a week. Acquire
  // before reading to avoid stale writes across concurrent admin requests.
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtext('dos-score-week'), hashtext(${weekStart}))`,
  );

  // Released bests are independent of best_scores, which can include held attempts.
  const releasedRows = await db
    .select({
      userId: quizAttempts.userId,
      quizId: quizAttempts.quizId,
      score: quizAttempts.score,
    })
    .from(quizAttempts)
    .where(
      and(
        isNotNull(quizAttempts.releasedAt),
        isNotNull(quizAttempts.submittedAt),
        isNotNull(quizAttempts.score),
        inArray(quizAttempts.userId, userIds),
      ),
    )
    .orderBy(asc(quizAttempts.quizId));
  const releasedBest = new Map<string, number>();
  for (const row of releasedRows) {
    if (row.score === null) continue;
    const score = Number(row.score);
    if (!Number.isFinite(score)) continue;
    const key = `${row.userId}:${row.quizId}`;
    releasedBest.set(key, Math.max(releasedBest.get(key) ?? score, score));
  }

  // All best scores in the target week, with the quiz track each belongs to.
  const bestRows = await db
    .select({
      userId: bestScores.userId,
      quizId: bestScores.quizId,
      bestScore: bestScores.bestScore,
      excludedFromScoring: quizzes.excludedFromScoring,
      isTest: quizzes.isTest,
      quizType: quizzes.quizType,
      courseId: quizzes.courseId,
      jambSubjectId: quizzes.jambSubjectId,
    })
    .from(bestScores)
    .innerJoin(quizzes, eq(bestScores.quizId, quizzes.id))
    .where(and(inArray(bestScores.userId, userIds), eq(quizzes.weekStart, weekStart)))
    .orderBy(asc(bestScores.quizId));

  const cgpaRows = bestRows
    .filter(
      (row) =>
        !row.excludedFromScoring &&
        !row.isTest &&
        row.quizType === "course" &&
        row.courseId !== null &&
        releasedBest.has(`${row.userId}:${row.quizId}`),
    )
    .map((row) => ({
      userId: row.userId,
      bestScore: releasedBest.get(`${row.userId}:${row.quizId}`)!,
    }));
  const postUtmeRows = bestRows
    .filter(
      (row) =>
        !row.excludedFromScoring &&
        !row.isTest &&
        row.quizType === "course" &&
        row.jambSubjectId !== null &&
        releasedBest.has(`${row.userId}:${row.quizId}`),
    )
    .map((row) => ({
      userId: row.userId,
      bestScore: releasedBest.get(`${row.userId}:${row.quizId}`)!,
    }));

  const cgpaValues = computeCgpa(cgpaRows);
  const postUtmeValues = computePostUtme(postUtmeRows);

  const missingCgpa = userIds.filter((id) => !cgpaValues.has(id));
  const missingPostUtme = userIds.filter((id) => !postUtmeValues.has(id));
  if (missingCgpa.length)
    await db
      .delete(cgpaRecords)
      .where(
        and(
          eq(cgpaRecords.weekStart, weekStart),
          inArray(cgpaRecords.userId, missingCgpa),
        ),
      );
  if (missingPostUtme.length)
    await db
      .delete(postUtmeScores)
      .where(
        and(
          eq(postUtmeScores.weekStart, weekStart),
          inArray(postUtmeScores.userId, missingPostUtme),
        ),
      );

  if (cgpaValues.size > 0) {
    await db
      .insert(cgpaRecords)
      .values(
        [...cgpaValues].map(([userId, value]) => ({
          userId,
          weekStart,
          cgpaValue: value.toFixed(2),
        })),
      )
      .onConflictDoUpdate({
        target: [cgpaRecords.userId, cgpaRecords.weekStart],
        set: { cgpaValue: sql`excluded.cgpa_value` },
      });
  }

  if (postUtmeValues.size > 0) {
    await db
      .insert(postUtmeScores)
      .values(
        [...postUtmeValues].map(([userId, result]) => ({
          userId,
          weekStart,
          rawScore: result.rawScore.toFixed(2),
          convertedScore50: result.convertedScore50.toFixed(2),
        })),
      )
      .onConflictDoUpdate({
        target: [postUtmeScores.userId, postUtmeScores.weekStart],
        set: {
          rawScore: sql`excluded.raw_score`,
          convertedScore50: sql`excluded.converted_score_50`,
        },
      });
  }

  return { cgpaUsers: cgpaValues.size, postUtmeUsers: postUtmeValues.size };
}
