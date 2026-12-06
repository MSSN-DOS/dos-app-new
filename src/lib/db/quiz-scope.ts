import { and, eq } from "drizzle-orm";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import type { AuthContext } from "@/lib/auth/guard";
import { getTeachingScope, isTrackAllowed } from "@/lib/auth/teaching-scope";
import { getDb, type Db } from "@/lib/db";
import {
  courses,
  jambSubjects,
  passages,
  questions,
  quizQuestions,
  quizzes,
  topics,
} from "@/lib/db/schema";
import { editableQuiz, ownedQuiz, type QuizRow } from "@/lib/db/quiz-builder";
import type { QuizScopeDetails, QuizScopeInput } from "@/lib/validation/quiz-scope";

async function labels(
  db: Pick<Db, "select">,
  scope: Pick<QuizRow, "courseId" | "topicId" | "jambSubjectId">,
) {
  const [course] =
    scope.courseId == null
      ? []
      : await db
          .select({ code: courses.code, title: courses.title })
          .from(courses)
          .where(eq(courses.id, scope.courseId))
          .limit(1);
  const [topic] =
    scope.topicId == null
      ? []
      : await db
          .select({ title: topics.title })
          .from(topics)
          .where(eq(topics.id, scope.topicId))
          .limit(1);
  const [subject] =
    scope.jambSubjectId == null
      ? []
      : await db
          .select({ name: jambSubjects.name })
          .from(jambSubjects)
          .where(eq(jambSubjects.id, scope.jambSubjectId))
          .limit(1);
  return {
    courseLabel: course
      ? `${course.code} · ${course.title}`
      : (subject?.name ?? "Unavailable subject"),
    topicLabel: topic?.title ?? null,
  };
}
export async function readQuizScope(
  id: number,
  auth: AuthContext,
): Promise<QuizScopeDetails> {
  const db = getDb();
  const quiz = await ownedQuiz(db, id, auth);
  if (!isTrackAllowed(await getTeachingScope(db, auth), quiz))
    throw new QuizAuthoringError(403, "This quiz is outside your teaching assignments");
  return {
    quizType: quiz.quizType,
    revision: quiz.builderRevision ?? 0,
    courseId: quiz.courseId,
    topicId: quiz.topicId,
    jambSubjectId: quiz.jambSubjectId,
    ...(await labels(db, quiz)),
  };
}
export async function changeQuizScope(
  id: number,
  auth: AuthContext,
  input: QuizScopeInput,
): Promise<QuizScopeDetails> {
  return getDb().transaction(async (tx) => {
    // The quiz row is the shared serialization point for attempt creation and lifecycle writes.
    await tx
      .select({ id: quizzes.id })
      .from(quizzes)
      .where(eq(quizzes.id, id))
      .limit(1)
      .for("update");
    const quiz = await editableQuiz(tx, id, auth);
    if ((quiz.builderRevision ?? 0) !== input.revision)
      throw new QuizAuthoringError(
        409,
        "This quiz changed in another session. Reload before changing its course.",
      );
    if ((quiz.courseId !== null) !== (input.courseId !== null))
      throw new QuizAuthoringError(
        422,
        "Keep the quiz on its original course or JAMB track",
        [
          {
            field: "courseId",
            message: "Create a separate quiz to change academic track",
          },
        ],
      );
    if ((quiz.quizType === "topic") !== (input.topicId !== null))
      throw new QuizAuthoringError(
        422,
        "Topic quizzes need a topic; Course quizzes cannot have one",
        [{ field: "topicId", message: "Choose a topic for a Topic quiz only" }],
      );
    if (!isTrackAllowed(await getTeachingScope(tx, auth), input))
      throw new QuizAuthoringError(403, "You do not teach this course or JAMB subject");
    if (input.courseId !== null) {
      const [course] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .limit(1);
      if (!course)
        throw new QuizAuthoringError(422, "Choose an existing course", [
          { field: "courseId", message: "Course not found" },
        ]);
    } else {
      const [subject] = await tx
        .select({ id: jambSubjects.id })
        .from(jambSubjects)
        .where(eq(jambSubjects.id, input.jambSubjectId!))
        .limit(1);
      if (!subject)
        throw new QuizAuthoringError(422, "Choose an existing JAMB subject", [
          { field: "jambSubjectId", message: "Subject not found" },
        ]);
    }
    if (input.topicId !== null) {
      const [topic] = await tx
        .select({ id: topics.id })
        .from(topics)
        .where(and(eq(topics.id, input.topicId), eq(topics.courseId, input.courseId!)))
        .limit(1);
      if (!topic)
        throw new QuizAuthoringError(422, "Choose a topic belonging to this course", [
          { field: "topicId", message: "The topic does not belong to this course" },
        ]);
    }
    const attached = await tx
      .select({ builderQuizId: questions.builderQuizId })
      .from(quizQuestions)
      .innerJoin(questions, eq(questions.id, quizQuestions.questionId))
      .where(eq(quizQuestions.quizId, id))
      .orderBy(questions.id);
    if (attached.some((q) => q.builderQuizId !== id))
      throw new QuizAuthoringError(
        409,
        "This draft contains shared bank questions. Copy them into the quiz builder before changing its course.",
      );
    const track = {
      courseId: input.courseId,
      topicId: input.topicId,
      jambSubjectId: input.jambSubjectId,
    };
    const [updated] = await tx
      .update(quizzes)
      .set({ ...track, builderRevision: input.revision + 1 })
      .where(
        and(
          eq(quizzes.id, id),
          eq(quizzes.builderRevision, input.revision),
          eq(quizzes.status, "draft"),
          eq(quizzes.attemptsStarted, false),
        ),
      )
      .returning({ id: quizzes.id });
    if (!updated)
      throw new QuizAuthoringError(
        409,
        "This quiz changed in another session. Reload before changing its course.",
      );
    await tx.update(questions).set(track).where(eq(questions.builderQuizId, id));
    await tx.update(passages).set(track).where(eq(passages.builderQuizId, id));
    return {
      ...track,
      quizType: quiz.quizType,
      revision: input.revision + 1,
      ...(await labels(tx, track)),
    };
  });
}
