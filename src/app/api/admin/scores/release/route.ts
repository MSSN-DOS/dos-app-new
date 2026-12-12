import { and, asc, eq, isNotNull, isNull, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { errorResponse } from "@/lib/api/response";
import { requireAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db";
import { quizAttempts, quizzes } from "@/lib/db/schema";
import { recomputeWeeklyScores } from "@/lib/scoring/apply-release";
import { releaseSchema, type ReleaseInput } from "@/lib/validation/scores";

function validationError(err: ZodError): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: err.issues.map((i) => ({
          field: i.path.join(".") || "body",
          code: i.code,
          message: i.message,
        })),
      },
    },
    { status: 422 },
  );
}

class NotFoundError extends Error {}
class PendingGradingError extends Error {}

async function releaseHeldAttempts(
  db: Pick<ReturnType<typeof getDb>, "select" | "update">,
  input: ReleaseInput,
): Promise<{
  releasedCount: number;
  weeks: string[];
  userIds: number[];
  counts: Map<number, number>;
  releasedAt: Date;
}> {
  const heldRows = await db
    .select({
      id: quizAttempts.id,
      userId: quizAttempts.userId,
      quizId: quizAttempts.quizId,
      weekStart: quizzes.weekStart,
      score: quizAttempts.score,
    })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
    .where(
      and(
        isNotNull(quizAttempts.submittedAt),
        isNull(quizAttempts.releasedAt),
        isNull(quizzes.removedAt),
        "quizId" in input
          ? eq(quizAttempts.quizId, input.quizId)
          : eq(quizzes.weekStart, input.weekStart),
      ),
    )
    .orderBy(asc(quizAttempts.id));

  if (heldRows.length === 0) {
    throw new NotFoundError();
  }
  if (heldRows.some((row) => row.score === null)) throw new PendingGradingError();

  const attemptIds = heldRows.map((row) => row.id);
  const releasedAt = new Date();
  const counts = new Map<number, number>();
  for (const row of heldRows) counts.set(row.quizId, (counts.get(row.quizId) ?? 0) + 1);
  await db
    .update(quizAttempts)
    .set({ releasedAt })
    .where(inArray(quizAttempts.id, attemptIds));

  return {
    releasedCount: attemptIds.length,
    counts,
    releasedAt,
    weeks: [
      ...new Set(heldRows.flatMap((row) => (row.weekStart ? [row.weekStart] : []))),
    ],
    userIds: [...new Set(heldRows.map((row) => row.userId))],
  };
}

/** POST /api/admin/scores/release — {quizId} or {weekStart}; recomputes CGPA + Post-UTME. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireAuth(request, ["admin"]);
    const db = getDb();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    const parsed = releaseSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    // Release first, then recompute every affected (user, week) pair synchronously.
    const { releasedCount, recomputed } = await db.transaction(async (tx) => {
      // Serialize releases, then lock matching quiz rows before re-reading held
      // attempts. Removal also takes quiz row locks before score-week locks.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('dos-score-release'), 0)`,
      );
      await tx.execute(
        sql`select id from quizzes where ${"quizId" in parsed.data ? sql`id = ${parsed.data.quizId}` : sql`week_start = ${parsed.data.weekStart}`} order by id for update`,
      );
      const { releasedCount, weeks, userIds, counts, releasedAt } =
        await releaseHeldAttempts(tx, parsed.data);

      // lifecycle_audit is existing JSONB: extending its event shape requires no
      // migration and preserves existing removal/restore records.
      for (const [quizId, count] of counts) {
        const event = JSON.stringify({
          action: "release",
          actorId: actor.userId,
          reason: "Released all completed pending results",
          at: releasedAt.toISOString(),
          releasedCount: count,
        });
        await tx
          .update(quizzes)
          .set({
            lifecycleAudit: sql`coalesce(${quizzes.lifecycleAudit}, '[]'::jsonb) || jsonb_build_array(${event}::jsonb)`,
          })
          .where(eq(quizzes.id, quizId));
      }
      const recomputed = [];
      for (const weekStart of weeks.sort()) {
        const result = await recomputeWeeklyScores(tx, userIds, weekStart);
        recomputed.push({ weekStart, ...result });
      }

      return { releasedCount, recomputed };
    });
    return NextResponse.json({
      data: { releasedCount, recomputed },
    });
  } catch (error) {
    if (error instanceof PendingGradingError)
      return NextResponse.json(
        {
          error: {
            code: "CONFLICT",
            message: "Finish teacher essay grading before releasing these results",
          },
        },
        { status: 409 },
      );
    if (error instanceof NotFoundError) {
      return NextResponse.json(
        {
          error: { code: "NOT_FOUND", message: "No held attempts match this selection" },
        },
        { status: 404 },
      );
    }
    console.error(error);
    return errorResponse(error);
  }
}
