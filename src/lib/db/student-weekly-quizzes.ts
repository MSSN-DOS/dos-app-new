import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { AuthContext } from "@/lib/auth/guard";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { getDb } from "@/lib/db";
import {
  courses,
  courseFaculties,
  departments,
  studentProfiles,
  quizzes,
  quizAttempts,
} from "@/lib/db/schema";
import { studentCanAccessQuiz } from "@/lib/quizzes/access";
import { weeklyQuizWindow } from "@/lib/quizzes/weekly";
import { resolveCourseQuizWindow } from "@/lib/quizzes/window";
import { runWeeklyQuizzes, weeklyCourseEligibility } from "./weekly-quizzes";

export async function studentWeeklyCourses(auth: AuthContext, now = new Date()) {
  const window = weeklyQuizWindow(now);
  const bounds = resolveCourseQuizWindow(window.weekStart);
  const empty = {
    open: false,
    weekStart: window.weekStart,
    closesAt: bounds.closesAt.toISOString(),
    courses: [],
  };
  if (!window.due) return empty;
  const db = getDb();
  const [profile] = await db
    .select({
      departmentId: studentProfiles.departmentId,
      levelId: studentProfiles.levelId,
      facultyId: departments.facultyId,
    })
    .from(studentProfiles)
    .innerJoin(departments, eq(departments.id, studentProfiles.departmentId))
    .where(eq(studentProfiles.userId, auth.userId))
    .limit(1);
  if (!profile) return empty;
  const visible = await db
    .select({ id: courses.id, code: courses.code, title: courses.title })
    .from(courses)
    .where(
      and(
        await weeklyCourseEligibility(db, window),
        eq(courses.levelId, profile.levelId),
        or(
          eq(courses.scopeType, "general"),
          and(
            eq(courses.scopeType, "department"),
            eq(courses.departmentId, profile.departmentId),
          ),
          and(eq(courses.scopeType, "faculty"), eq(courses.facultyId, profile.facultyId)),
          and(
            eq(courses.scopeType, "interfaculty"),
            sql`exists (select 1 from ${courseFaculties} where ${courseFaculties.courseId} = ${courses.id} and ${courseFaculties.facultyId} = ${profile.facultyId})`,
          ),
        ),
      ),
    )
    .orderBy(asc(courses.code), asc(courses.id));
  const generated = visible.length
    ? await db
        .select({ id: quizzes.id, courseId: quizzes.courseId, status: quizzes.status })
        .from(quizzes)
        .where(
          and(
            inArray(
              quizzes.courseId,
              visible.map((course) => course.id),
            ),
            eq(quizzes.automaticWeekly, true),
            eq(quizzes.weekStart, window.weekStart),
          ),
        )
        .orderBy(asc(quizzes.id))
    : [];
  const attempts = generated.length
    ? await db
        .select({ quizId: quizAttempts.quizId, submittedAt: quizAttempts.submittedAt })
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.userId, auth.userId),
            inArray(
              quizAttempts.quizId,
              generated.map((quiz) => quiz.id),
            ),
          ),
        )
        .orderBy(asc(quizAttempts.id))
    : [];
  return {
    ...empty,
    open: true,
    courses: visible.map((course) => {
      const quiz = generated.find((quiz) => quiz.courseId === course.id);
      const taken = attempts.filter((attempt) => attempt.quizId === quiz?.id);
      return {
        ...course,
        state: taken.some((attempt) => attempt.submittedAt == null)
          ? ("resume" as const)
          : quiz && quiz.status !== "published"
            ? ("unavailable" as const)
            : taken.length
              ? ("completed" as const)
              : ("start" as const),
      };
    }),
  };
}

export async function startStudentWeeklyCourse(
  courseId: number,
  auth: AuthContext,
  now = new Date(),
) {
  if (!weeklyQuizWindow(now).due)
    throw new QuizAuthoringError(
      409,
      "Course Quiz starts are available only on Saturday and Sunday (WAT).",
    );
  const db = getDb();
  if (!(await studentCanAccessQuiz(db, auth.userId, { courseId, jambSubjectId: null })))
    throw new QuizAuthoringError(403, "This course is not available to you.");
  // An already-started attempt keeps its frozen question IDs even if an admin
  // withdraws the shared quiz. The attempt service enforces its original deadline.
  const [open] = await db
    .select({ quizId: quizzes.id })
    .from(quizAttempts)
    .innerJoin(quizzes, eq(quizzes.id, quizAttempts.quizId))
    .where(
      and(
        eq(quizAttempts.userId, auth.userId),
        isNull(quizAttempts.submittedAt),
        eq(quizzes.courseId, courseId),
        eq(quizzes.automaticWeekly, true),
        eq(quizzes.weekStart, weeklyQuizWindow(now).weekStart),
      ),
    )
    .limit(1);
  if (open) return { quizId: open.quizId };
  const result = await runWeeklyQuizzes(courseId, now);
  const release = result.results[0];
  if (!release)
    throw new QuizAuthoringError(
      404,
      "This course is not in the active academic session.",
    );
  if (release.status === "missing" || release.status === "error" || !release.quizId)
    throw new QuizAuthoringError(
      409,
      release.message ?? "No published questions are available for this course yet.",
    );
  return { quizId: release.quizId };
}
