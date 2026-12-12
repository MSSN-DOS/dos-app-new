import { and, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { getDb } from "@/lib/db";
import { courses, jambSubjects, quizAttempts, quizzes, users } from "@/lib/db/schema";
import type { QuizActivityQuery } from "@/lib/validation/quiz-activity";

// Correlated counts keep the parent quiz row unique even with repeat submissions.
const students = sql<number>`(select count(distinct a.user_id)::int from quiz_attempts a where a.quiz_id = ${quizzes.id} and a.submitted_at is not null)`;
const submissions = sql<number>`(select count(*)::int from quiz_attempts a where a.quiz_id = ${quizzes.id} and a.submitted_at is not null)`;
const pending = sql<number>`(select count(*)::int from quiz_attempts a where a.quiz_id = ${quizzes.id} and a.submitted_at is not null and a.released_at is null)`;
const released = sql<number>`(select count(*)::int from quiz_attempts a where a.quiz_id = ${quizzes.id} and a.submitted_at is not null and a.released_at is not null)`;
const ungraded = sql<number>`(select count(*)::int from quiz_attempts a where a.quiz_id = ${quizzes.id} and a.submitted_at is not null and a.released_at is null and a.score is null)`;
const fields = {
  id: quizzes.id,
  title: quizzes.title,
  quizType: quizzes.quizType,
  author: users.fullName,
  publishedAt: quizzes.publishedAt,
  courseCode: courses.code,
  subjectName: jambSubjects.name,
  status: quizzes.status,
  removedAt: quizzes.removedAt,
  isTest: quizzes.isTest,
  excludedFromScoring: quizzes.excludedFromScoring,
  students,
  submissions,
  pending,
  released,
  ungraded,
};
function baseQuery() {
  return getDb()
    .select(fields)
    .from(quizzes)
    .innerJoin(users, eq(quizzes.createdBy, users.id))
    .leftJoin(courses, eq(quizzes.courseId, courses.id))
    .leftJoin(jambSubjects, eq(quizzes.jambSubjectId, jambSubjects.id));
}
function pagination(page: number, pageSize: number, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { page: Math.min(page, totalPages), pageSize, total, totalPages };
}
export async function listQuizActivity(query: QuizActivityQuery) {
  const conditions = and(
    // Keep previously published/removed quizzes with submissions visible for auditing.
    or(
      eq(quizzes.status, "published"),
      isNotNull(quizzes.publishedAt),
      sql`${submissions} > 0`,
    ),
    query.type === "all" ? undefined : eq(quizzes.quizType, query.type),
    query.search
      ? or(
          ilike(quizzes.title, `%${query.search}%`),
          ilike(courses.code, `%${query.search}%`),
          ilike(jambSubjects.name, `%${query.search}%`),
          ilike(users.fullName, `%${query.search}%`),
        )
      : undefined,
    query.status === "pending"
      ? sql`${pending} > 0`
      : query.status === "released"
        ? sql`${released} > 0 and ${pending} = 0`
        : query.status === "unattempted"
          ? sql`${submissions} = 0`
          : undefined,
  );
  const db = getDb();
  const [count] = await db
    .select({
      total: sql<number>`count(*)::int`,
      submissions: sql<number>`coalesce(sum(${submissions}), 0)::int`,
      pending: sql<number>`coalesce(sum(${pending}), 0)::int`,
      released: sql<number>`coalesce(sum(${released}), 0)::int`,
    })
    .from(quizzes)
    .innerJoin(users, eq(quizzes.createdBy, users.id))
    .leftJoin(courses, eq(quizzes.courseId, courses.id))
    .leftJoin(jambSubjects, eq(quizzes.jambSubjectId, jambSubjects.id))
    .where(conditions)
    .orderBy(sql`1`);
  const total = Number(count?.total ?? 0);
  const meta = pagination(query.page, query.pageSize, total);
  const data = await baseQuery()
    .where(conditions)
    .orderBy(desc(quizzes.publishedAt), desc(quizzes.id))
    .limit(query.pageSize)
    .offset((meta.page - 1) * query.pageSize);
  return {
    data,
    meta,
    summary: {
      submissions: Number(count?.submissions ?? 0),
      pending: Number(count?.pending ?? 0),
      released: Number(count?.released ?? 0),
    },
  };
}
export async function getQuizActivity(id: number, page: number, pageSize: number) {
  const db = getDb();
  const [quiz] = await baseQuery()
    .where(eq(quizzes.id, id))
    .orderBy(desc(quizzes.id))
    .limit(1);
  if (!quiz) throw new QuizAuthoringError(404, "Quiz not found");
  const meta = pagination(page, pageSize, Number(quiz.students));
  const participantWhere = sql`exists (select 1 from quiz_attempts a where a.quiz_id = ${id} and a.user_id = ${users.id} and a.submitted_at is not null)`;
  const people = await db
    .select({ userId: users.id, fullName: users.fullName, identifier: users.identifier })
    .from(users)
    .where(participantWhere)
    .orderBy(users.fullName, users.id)
    .limit(pageSize)
    .offset((meta.page - 1) * pageSize);
  const attempts = people.length
    ? await db
        .select({
          id: quizAttempts.id,
          userId: quizAttempts.userId,
          number: quizAttempts.attemptNumber,
          submittedAt: quizAttempts.submittedAt,
          releasedAt: quizAttempts.releasedAt,
          score: quizAttempts.score,
        })
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.quizId, id),
            isNotNull(quizAttempts.submittedAt),
            inArray(
              quizAttempts.userId,
              people.map((p) => p.userId),
            ),
          ),
        )
        .orderBy(quizAttempts.userId, quizAttempts.attemptNumber)
    : [];
  const [audit] = await db
    .select({ events: quizzes.lifecycleAudit })
    .from(quizzes)
    .where(eq(quizzes.id, id))
    .limit(1);
  const events = audit?.events ?? [];
  const actorIds = [...new Set(events.map((e) => e.actorId))];
  const actors = actorIds.length
    ? await db
        .select({ id: users.id, name: users.fullName })
        .from(users)
        .where(inArray(users.id, actorIds))
        .orderBy(users.id)
    : [];
  return {
    data: {
      quiz,
      participants: people.map((p) => ({
        ...p,
        attempts: attempts
          .filter((a) => a.userId === p.userId)
          .map((a) => ({
            id: a.id,
            number: a.number,
            submittedAt: a.submittedAt,
            releasedAt: a.releasedAt,
            score: a.score,
          })),
      })),
      history: events
        .map((e) => ({
          action: e.action,
          at: e.at,
          actor: actors.find((a) => a.id === e.actorId)?.name ?? "Administrator",
          count: e.action === "release" ? (e.releasedCount ?? null) : null,
        }))
        .reverse(),
      historyAvailable: events.some((e) => e.action === "release"),
    },
    meta,
  };
}
