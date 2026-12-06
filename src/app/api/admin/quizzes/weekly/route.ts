import { NextResponse } from "next/server";
import { parsePagination } from "@/lib/api/pagination";
import {
  quizAuthoringErrorResponse,
  QuizAuthoringError,
  requestJson,
} from "@/lib/api/quiz-authoring";
import { requireAuth } from "@/lib/auth/guard";
import { readWeeklyReadiness, runWeeklyQuizzes } from "@/lib/db/weekly-quizzes";
import { weeklyQuizRunSchema } from "@/lib/validation/weekly-quizzes";
export async function GET(request: Request) {
  try {
    await requireAuth(request, ["admin"]);
    const pagination = parsePagination(new URL(request.url).searchParams);
    if (!pagination.ok)
      throw new QuizAuthoringError(
        422,
        "Invalid pagination",
        pagination.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      );
    return NextResponse.json(
      await readWeeklyReadiness(pagination.params.page, pagination.params.pageSize),
    );
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
export async function POST(request: Request) {
  try {
    await requireAuth(request, ["admin"]);
    const input = weeklyQuizRunSchema.parse(await requestJson(request));
    return NextResponse.json(await runWeeklyQuizzes(input.courseId));
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
