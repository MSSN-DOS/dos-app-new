import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { quizAuthoringErrorResponse, requestJson } from "@/lib/api/quiz-authoring";
import { startStudentWeeklyCourse } from "@/lib/db/student-weekly-quizzes";
import { studentWeeklyStartSchema } from "@/lib/validation/student-weekly-quizzes";
export const maxDuration = 300;
export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request, ["student"]);
    const { courseId } = studentWeeklyStartSchema.parse(await requestJson(request));
    return NextResponse.json(
      { data: await startStudentWeeklyCourse(courseId, auth) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
