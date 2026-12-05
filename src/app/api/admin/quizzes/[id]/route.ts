import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import {
  quizAuthoringErrorResponse,
  quizAuthoringId,
  requestJson,
} from "@/lib/api/quiz-authoring";
import { quizRemovalImpact, changeQuizRemoval } from "@/lib/db/quiz-removal";
import { quizRemovalSchema } from "@/lib/validation/quiz-removal";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    await requireAuth(request, ["admin"]);
    return NextResponse.json(
      { data: await quizRemovalImpact(quizAuthoringId((await params).id)) },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireAuth(request, ["admin"]);
    const id = quizAuthoringId((await params).id);
    const input = quizRemovalSchema.parse(await requestJson(request));
    return NextResponse.json({ data: await changeQuizRemoval(id, actor.userId, input) });
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}

/** Old clients fail closed: permanent quiz/content deletion is no longer supported. */
export async function DELETE(request: Request, { params }: Context) {
  try {
    await requireAuth(request, ["admin"]);
    quizAuthoringId((await params).id);
    return NextResponse.json(
      {
        error: {
          code: "RECOVERABLE_REMOVAL_REQUIRED",
          message:
            "Use Remove quiz to review the score impact and keep questions recoverable.",
        },
      },
      { status: 409 },
    );
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
