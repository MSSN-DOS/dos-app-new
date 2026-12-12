import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { quizAuthoringErrorResponse, quizAuthoringId } from "@/lib/api/quiz-authoring";
import { getQuizActivity } from "@/lib/db/quiz-activity";
import { quizActivityDetailQuerySchema } from "@/lib/validation/quiz-activity";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth(request, ["admin"]);
    const id = quizAuthoringId((await params).id);
    const query = quizActivityDetailQuerySchema.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return NextResponse.json(await getQuizActivity(id, query.page, query.pageSize), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
