import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { quizAuthoringErrorResponse } from "@/lib/api/quiz-authoring";
import { studentWeeklyCourses } from "@/lib/db/student-weekly-quizzes";
export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request, ["student"]);
    return NextResponse.json(
      { data: await studentWeeklyCourses(auth) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
