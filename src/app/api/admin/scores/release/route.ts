import { and, asc, eq, isNotNull, isNull, inArray } from "drizzle-orm";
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
): Promise<{ releasedCount: number; weeks: string[]; userIds: number[] }> {
  const heldRows = await db
    .select({
      id: quizAttempts.id,
      userId: quizAttempts.userId,
      weekStart: quizzes.weekStart,
      score: quizAttempts.score,
    })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
    .where(
      and(
        isNotNull(quizAttempts.submittedAt),
        isNull(quizAttempts.releasedAt),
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
  await db
    .update(quizAttempts)
    .set({ releasedAt: new Date() })
    .where(inArray(quizAttempts.id, attemptIds));

  return {
    releasedCount: attemptIds.length,
    weeks: [
      ...new Set(heldRows.flatMap((row) => (row.weekStart ? [row.weekStart] : []))),
    ],
    userIds: [...new Set(heldRows.map((row) => row.userId))],
  };
}

/** POST /api/admin/scores/release — {quizId} or {weekStart}; recomputes CGPA + Post-UTME. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    await requireAuth(request, ["admin"]);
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
      const { releasedCount, weeks, userIds } = await releaseHeldAttempts(
        tx,
        parsed.data,
      );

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
