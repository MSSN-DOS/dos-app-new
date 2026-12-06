import { NextResponse } from "next/server";
import {
  quizAuthoringErrorResponse,
  quizAuthoringId,
  requestJson,
} from "@/lib/api/quiz-authoring";
import { requireAuth } from "@/lib/auth/guard";
import { changeQuizScope, readQuizScope } from "@/lib/db/quiz-scope";
import { quizScopeSchema } from "@/lib/validation/quiz-scope";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  try {
    const auth = await requireAuth(request, ["admin", "teacher"]);
    const id = quizAuthoringId((await params).id);
    return NextResponse.json({ data: await readQuizScope(id, auth) });
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
export async function PATCH(request: Request, { params }: Context) {
  try {
    const auth = await requireAuth(request, ["admin", "teacher"]);
    const id = quizAuthoringId((await params).id);
    const input = quizScopeSchema.parse(await requestJson(request));
    return NextResponse.json({ data: await changeQuizScope(id, auth, input) });
  } catch (error) {
    return quizAuthoringErrorResponse(error);
  }
}
