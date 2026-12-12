import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { quizAuthoringErrorResponse } from "@/lib/api/quiz-authoring";
import { listQuizActivity } from "@/lib/db/quiz-activity";
import { quizActivityQuerySchema } from "@/lib/validation/quiz-activity";

export async function GET(request: Request) {
  try {
    await requireAuth(request, ["admin"]);
    const query = quizActivityQuerySchema.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return NextResponse.json(await listQuizActivity(query), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
