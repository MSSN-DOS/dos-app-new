import { randomUUID } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  sql,
} from "drizzle-orm";
import { getDb, type Db } from "@/lib/db";
import {
  academicSessions,
  courses,
  passages,
  questionBlanks,
  questionOptions,
  questions,
  quizImages,
  quizQuestions,
  quizzes,
  roles,
  users,
  weeklyQuizReleases,
} from "@/lib/db/schema";
import { getActiveSemester } from "@/lib/semester";
import { chooseWeeklyPool, weeklyQuizWindow } from "@/lib/quizzes/weekly";
import {
  builderPassagePublishSchema,
  quizQuestionPublishSchema,
} from "@/lib/validation/quiz-questions";
import type {
  WeeklyCourseReadiness,
  WeeklyReleaseStatus,
} from "@/lib/validation/weekly-quizzes";
import { persistQuizRichText, quizImagePaths } from "@/lib/quizzes/images";
import {
  copyQuizImageObject,
  removeQuizImageObject,
} from "@/lib/storage/supabase-storage";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Course = typeof courses.$inferSelect;
type Window = ReturnType<typeof weeklyQuizWindow>;
const fields = {
  id: courses.id,
  code: courses.code,
  title: courses.title,
  sessionId: courses.sessionId,
  levelId: courses.levelId,
  semester: courses.semester,
  scopeType: courses.scopeType,
  departmentId: courses.departmentId,
  facultyId: courses.facultyId,
};
async function eligibility(db: Db, window: Window) {
  const [session] = await db
    .select({ id: academicSessions.id })
    .from(academicSessions)
    .where(
      and(
        lte(academicSessions.harmattanStart, window.weekStart),
        gte(academicSessions.rainEnd, window.weekStart),
      ),
    )
    .orderBy(desc(academicSessions.harmattanStart))
    .limit(1);
  const semester = await getActiveSemester(db, window.sourceEnd);
  return session
    ? and(eq(courses.sessionId, session.id), eq(courses.semester, semester))
    : sql`false`;
}
const empty = (course: Course): WeeklyCourseReadiness => ({
  courseId: course.id,
  courseCode: course.code,
  courseTitle: course.title,
  status: "pending",
  quizId: null,
  questionCount: 0,
  poolSize: 0,
  currentWeekCount: 0,
  sourceQuizCount: 0,
  draftQuizCount: 0,
  message: null,
});

export async function readWeeklyReadiness(page = 1, pageSize = 10, now = new Date()) {
  const db = getDb(),
    window = weeklyQuizWindow(now),
    condition = await eligibility(db, window);
  const [{ total }] = await db.select({ total: count() }).from(courses).where(condition);
  const totalPages = Math.max(1, Math.ceil(total / pageSize)),
    currentPage = Math.min(page, totalPages);
  const selected = await db
    .select(fields)
    .from(courses)
    .where(condition)
    .orderBy(asc(courses.code), asc(courses.id))
    .limit(pageSize)
    .offset((currentPage - 1) * pageSize);
  const data: WeeklyCourseReadiness[] = [];
  for (const course of selected) {
    const [release] = await db
      .select()
      .from(weeklyQuizReleases)
      .where(
        and(
          eq(weeklyQuizReleases.courseId, course.id),
          eq(weeklyQuizReleases.weekStart, window.weekStart),
        ),
      )
      .limit(1);
    const courseQuizzes = await db
      .select({
        id: quizzes.id,
        status: quizzes.status,
        questionCount: quizzes.questionCount,
        automaticWeekly: quizzes.automaticWeekly,
      })
      .from(quizzes)
      .where(
        and(
          eq(quizzes.courseId, course.id),
          eq(quizzes.quizType, "course"),
          eq(quizzes.weekStart, window.weekStart),
        ),
      )
      .orderBy(asc(quizzes.id));
    const manual = courseQuizzes.find(
      (quiz) => quiz.status === "published" && !quiz.automaticWeekly,
    );
    const row: WeeklyCourseReadiness = {
      ...empty(course),
      ...(release
        ? {
            status: release.status as WeeklyReleaseStatus,
            quizId: release.quizId,
            questionCount: release.questionCount,
            poolSize: release.poolSize,
            currentWeekCount: release.currentWeekCount,
            sourceQuizCount: release.sourceQuizCount,
            message: release.message,
          }
        : {}),
      draftQuizCount: courseQuizzes.filter(
        (quiz) => quiz.status === "draft" && !quiz.automaticWeekly,
      ).length,
    };
    if (manual)
      Object.assign(row, {
        status: "manual",
        quizId: manual.id,
        questionCount: manual.questionCount,
        message: "Published Course Quiz is ready.",
      });
    const automatic = courseQuizzes.find((quiz) => quiz.automaticWeekly);
    if (!manual && automatic && automatic.status !== "published") {
      Object.assign(row, {
        status: "error",
        quizId: automatic.id,
        questionCount: 0,
        message:
          "This automatic quiz was unpublished. Review it before restoring access.",
      });
    } else if (
      !manual &&
      !automatic &&
      ["manual", "generated", "fallback"].includes(row.status)
    ) {
      // Release records are an audit trail, not proof that a deleted quiz is still available.
      Object.assign(row, {
        status: "pending",
        quizId: null,
        questionCount: 0,
        poolSize: 0,
        message:
          "The previously recorded quiz is no longer available. Check generation again.",
      });
    }
    if (row.status === "pending") {
      const [sourceCounts] = await db
        .select({
          quizzes: sql<number>`count(distinct ${quizzes.id})::int`,
          questions: sql<number>`count(distinct case when ${questions.status} = 'published' and ${questions.questionType} in ('options', 'fill_in_gap') then ${questions.id} end)::int`,
        })
        .from(quizzes)
        .leftJoin(quizQuestions, eq(quizQuestions.quizId, quizzes.id))
        .leftJoin(questions, eq(questions.id, quizQuestions.questionId))
        .where(
          and(
            eq(quizzes.courseId, course.id),
            eq(quizzes.quizType, "topic"),
            eq(quizzes.status, "published"),
            gte(
              sql`coalesce(${quizzes.publishedAt}, ${quizzes.createdAt})`,
              window.sourceStart.toISOString(),
            ),
            lt(
              sql`coalesce(${quizzes.publishedAt}, ${quizzes.createdAt})`,
              window.sourceEnd.toISOString(),
            ),
          ),
        );
      row.sourceQuizCount = Number(sourceCounts?.quizzes ?? 0);
      row.currentWeekCount = Number(sourceCounts?.questions ?? 0);
      row.message =
        "Published source counts are shown; eligibility and duplicate checks run at generation.";
    }
    if (!window.due && row.status === "pending")
      row.message = "Automatic publishing runs at Saturday 00:00 WAT.";
    data.push(row);
  }
  return {
    weekStart: window.weekStart,
    data,
    meta: { page: currentPage, pageSize, total, totalPages },
  };
}
async function storeRelease(tx: Transaction, window: Window, row: WeeklyCourseReadiness) {
  const values = {
    courseId: row.courseId,
    weekStart: window.weekStart,
    quizId: row.quizId,
    status: row.status,
    questionCount: row.questionCount,
    poolSize: row.poolSize,
    currentWeekCount: row.currentWeekCount,
    sourceQuizCount: row.sourceQuizCount,
    message: row.message,
    checkedAt: new Date(),
  };
  await tx
    .insert(weeklyQuizReleases)
    .values(values)
    .onConflictDoUpdate({
      target: [weeklyQuizReleases.courseId, weeklyQuizReleases.weekStart],
      set: values,
    });
  return row;
}
async function generateCourse(
  course: Course,
  window: Window,
  ownerId: number,
  now: Date,
) {
  const copied: string[] = [];
  try {
    return await getDb().transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('dos-weekly-quiz'), ${course.id})`,
      );
      const row = empty(course);
      const existing = await tx
        .select()
        .from(quizzes)
        .where(
          and(
            eq(quizzes.courseId, course.id),
            eq(quizzes.quizType, "course"),
            eq(quizzes.weekStart, window.weekStart),
          ),
        )
        .orderBy(asc(quizzes.id));
      row.draftQuizCount = existing.filter(
        (quiz) => quiz.status === "draft" && !quiz.automaticWeekly,
      ).length;
      const manual = existing.find(
        (quiz) => quiz.status === "published" && !quiz.automaticWeekly,
      );
      if (manual)
        return storeRelease(tx, window, {
          ...row,
          status: "manual",
          quizId: manual.id,
          questionCount: manual.questionCount,
          message: "Published Course Quiz is ready.",
        });
      const automatic = existing.find((quiz) => quiz.automaticWeekly);
      if (automatic) {
        const [previous] = await tx
          .select()
          .from(weeklyQuizReleases)
          .where(
            and(
              eq(weeklyQuizReleases.courseId, course.id),
              eq(weeklyQuizReleases.weekStart, window.weekStart),
            ),
          )
          .limit(1);
        if (automatic.status !== "published")
          return storeRelease(tx, window, {
            ...row,
            status: "error",
            quizId: automatic.id,
            message:
              "This automatic quiz was unpublished. Review it before restoring access.",
          });
        return {
          ...row,
          ...(previous
            ? {
                status: previous.status as WeeklyReleaseStatus,
                quizId: automatic.id,
                questionCount: automatic.questionCount,
                poolSize: previous.poolSize,
                currentWeekCount: previous.currentWeekCount,
                sourceQuizCount: previous.sourceQuizCount,
                message: previous.message,
              }
            : {
                status: "generated" as const,
                quizId: automatic.id,
                questionCount: automatic.questionCount,
              }),
        };
      }
      if (!window.due)
        return storeRelease(tx, window, {
          ...row,
          message: "Automatic publishing runs at Saturday 00:00 WAT.",
        });
      // A course offering is session-scoped. Older offerings of the same code/level/semester
      // may supplement a short current-week pool, but never courses at a different level.
      const sourceCourses = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(
          and(
            eq(courses.code, course.code),
            eq(courses.levelId, course.levelId),
            eq(courses.semester, course.semester),
            eq(courses.scopeType, course.scopeType),
            course.departmentId == null
              ? isNull(courses.departmentId)
              : eq(courses.departmentId, course.departmentId),
            course.facultyId == null
              ? isNull(courses.facultyId)
              : eq(courses.facultyId, course.facultyId),
            course.scopeType === "interfaculty" ? eq(courses.id, course.id) : undefined,
          ),
        )
        .orderBy(asc(courses.id));
      const sourceRows = await tx
        .select({
          sourceQuizId: quizzes.id,
          sourceType: quizzes.quizType,
          sourceCourseId: quizzes.courseId,
          released: sql<Date>`coalesce(${quizzes.publishedAt}, ${quizzes.createdAt})`,
          question: questions,
        })
        .from(quizzes)
        .innerJoin(quizQuestions, eq(quizQuestions.quizId, quizzes.id))
        .innerJoin(questions, eq(questions.id, quizQuestions.questionId))
        .where(
          and(
            inArray(
              quizzes.courseId,
              sourceCourses.map((c) => c.id),
            ),
            eq(quizzes.status, "published"),
            eq(questions.status, "published"),
            eq(quizzes.automaticWeekly, false),
            lt(
              sql`coalesce(${quizzes.publishedAt}, ${quizzes.createdAt})`,
              window.sourceEnd.toISOString(),
            ),
          ),
        )
        .orderBy(
          desc(sql`coalesce(${quizzes.publishedAt}, ${quizzes.createdAt})`),
          asc(questions.id),
        )
        .limit(2000);
      const questionIds = [...new Set(sourceRows.map((source) => source.question.id))];
      const options = questionIds.length
        ? await tx
            .select()
            .from(questionOptions)
            .where(inArray(questionOptions.questionId, questionIds))
            .orderBy(asc(questionOptions.sortOrder))
        : [];
      const blanks = questionIds.length
        ? await tx
            .select()
            .from(questionBlanks)
            .where(inArray(questionBlanks.questionId, questionIds))
            .orderBy(asc(questionBlanks.blankIndex))
        : [];
      const passageIds = [
        ...new Set(
          sourceRows.flatMap((source) =>
            source.question.passageId ? [source.question.passageId] : [],
          ),
        ),
      ];
      const passageRows = passageIds.length
        ? await tx
            .select()
            .from(passages)
            .where(inArray(passages.id, passageIds))
            .orderBy(asc(passages.id))
        : [];
      const candidates = sourceRows.flatMap((source) => {
        const q = source.question;
        const current =
          source.sourceCourseId === course.id &&
          source.sourceType === "topic" &&
          new Date(source.released) >= window.sourceStart;
        // Current-week Course Quizzes are not fallback material for the same week.
        if (!current && new Date(source.released) >= window.sourceStart) return [];
        const opts = options.filter((option) => option.questionId === q.id),
          gaps = blanks.filter((blank) => blank.questionId === q.id);
        const passage = q.passageId
          ? passageRows.find((p) => p.id === q.passageId)
          : undefined;
        if (
          !["options", "fill_in_gap"].includes(q.questionType) ||
          (q.passageId &&
            (!passage ||
              !builderPassagePublishSchema.safeParse({
                ...passage,
                title: passage.title ?? "",
                clientKey: String(passage.id),
              }).success))
        )
          return [];
        if (
          !quizQuestionPublishSchema.safeParse({
            ...q,
            reasonRichText: q.reasonRichText ?? "",
            options: opts,
            blanks: gaps,
            marks: 1,
          }).success
        )
          return [];
        const signature = JSON.stringify([
          q.questionType,
          passage?.bodyRichText ?? "",
          q.bodyRichText,
          q.numericAnswer,
          q.numericTolerance,
          q.numericUnit,
          opts.map((o) => [o.optionText, o.isCorrect]),
          gaps.map((g) => g.acceptedAnswer),
        ]);
        return [
          {
            id: q.id,
            sourceQuizId: source.sourceQuizId,
            current,
            signature,
            questionType: q.questionType,
            question: q,
            options: opts,
            blanks: gaps,
            passage,
          },
        ];
      });
      const pool = chooseWeeklyPool(candidates);
      row.currentWeekCount = pool.filter((item) => item.current).length;
      row.poolSize = pool.length;
      row.sourceQuizCount = new Set(pool.map((item) => item.sourceQuizId)).size;
      if (!pool.length)
        return storeRelease(tx, window, {
          ...row,
          status: "missing",
          message:
            "No valid published objective questions are available. Add and publish Topic Quiz questions.",
        });
      const target = Math.min(50, pool.length);
      const [created] = await tx
        .insert(quizzes)
        .values({
          title: `${course.code} · Weekly quiz · ${window.weekStart}`,
          quizType: "course",
          courseId: course.id,
          topicId: null,
          jambSubjectId: null,
          weekStart: window.weekStart,
          questionCount: target,
          passMark: 60,
          status: "published",
          createdBy: ownerId,
          automaticWeekly: true,
          publishedAt: now,
          shuffleQuestions: true,
          shuffleOptions: true,
          timeLimitMinutes: null,
          timeLimitSeconds: null,
          allowMultipleAttempts: false,
          allowResume: true,
          instructions:
            "Answer every question. Your score will be available after the administrator releases it.",
          showAnswersAfter: "after_release",
          showResultAfter: "after_release",
        })
        .returning({ id: quizzes.id });
      const texts = pool.flatMap((item) => [
        item.question.bodyRichText,
        item.question.reasonRichText ?? "",
        item.passage?.bodyRichText ?? "",
        ...item.options.map((option) => option.optionText),
      ]);
      const imagePaths = [...new Set(texts.flatMap(quizImagePaths))];
      const registered = imagePaths.length
        ? await tx
            .select({ objectPath: quizImages.objectPath })
            .from(quizImages)
            .where(
              and(
                inArray(quizImages.objectPath, imagePaths),
                inArray(quizImages.quizId, [
                  ...new Set(pool.map((item) => item.sourceQuizId)),
                ]),
              ),
            )
            .orderBy(asc(quizImages.id))
        : [];
      if (
        imagePaths.some((path) => !registered.some((image) => image.objectPath === path))
      )
        throw new QuizAuthoringError(
          422,
          "A source image is unavailable. Review the published topic quizzes.",
        );
      const imageMap = new Map<string, string>();
      for (const source of imagePaths) {
        const extension = source.split(".").pop();
        if (!extension || !["png", "jpg", "jpeg", "webp"].includes(extension))
          throw new QuizAuthoringError(422, "A source image has an unsupported format.");
        const destination = `quizzes/${created.id}/${randomUUID()}.${extension}`;
        await copyQuizImageObject(source, destination);
        copied.push(destination);
        imageMap.set(source, destination);
        await tx
          .insert(quizImages)
          .values({ quizId: created.id, objectPath: destination, createdBy: ownerId });
      }
      const rich = (html: string) => {
        let result = persistQuizRichText(html);
        for (const [source, destination] of imageMap)
          result = result
            .replaceAll(
              `data-storage-path="${source}"`,
              `data-storage-path="${destination}"`,
            )
            .replaceAll(`src="${source}"`, `src="${destination}"`);
        return result;
      };
      const passageMap = new Map<number, number>();
      for (const item of pool)
        if (item.passage && !passageMap.has(item.passage.id)) {
          const [saved] = await tx
            .insert(passages)
            .values({
              builderQuizId: created.id,
              courseId: course.id,
              topicId: null,
              jambSubjectId: null,
              title: item.passage.title,
              bodyRichText: rich(item.passage.bodyRichText),
              status: "published",
              createdBy: ownerId,
            })
            .returning({ id: passages.id });
          passageMap.set(item.passage.id, saved.id);
        }
      for (const [index, item] of pool.entries()) {
        const q = item.question;
        const [saved] = await tx
          .insert(questions)
          .values({
            builderQuizId: created.id,
            courseId: course.id,
            topicId: null,
            jambSubjectId: null,
            questionType: q.questionType,
            numericAnswer: q.numericAnswer,
            numericTolerance: q.numericTolerance,
            numericUnit: q.numericUnit,
            shuffleOptions: true,
            bodyRichText: rich(q.bodyRichText),
            reasonRichText: rich(q.reasonRichText ?? ""),
            passageId: q.passageId ? (passageMap.get(q.passageId) ?? null) : null,
            status: "published",
            createdBy: ownerId,
          })
          .returning({ id: questions.id });
        if (item.options.length)
          await tx.insert(questionOptions).values(
            item.options.map((option) => ({
              questionId: saved.id,
              optionText: rich(option.optionText),
              isCorrect: option.isCorrect,
              sortOrder: option.sortOrder,
            })),
          );
        if (item.blanks.length)
          await tx.insert(questionBlanks).values(
            item.blanks.map((blank) => ({
              questionId: saved.id,
              blankIndex: blank.blankIndex,
              acceptedAnswer: blank.acceptedAnswer,
              caseSensitive: false,
            })),
          );
        await tx.insert(quizQuestions).values({
          quizId: created.id,
          questionId: saved.id,
          sortOrder: index,
          marks: 1,
        });
      }
      const fallback = pool.some((item) => !item.current);
      return storeRelease(tx, window, {
        ...row,
        quizId: created.id,
        questionCount: target,
        status: fallback ? "fallback" : "generated",
        message: `${fallback ? "Older published questions supplement this week's topic quizzes. " : ""}${target < 50 ? `Only ${target} valid questions were available; no duplicates were added.` : "Each attempt receives up to 50 questions from the frozen pool."}`,
      });
    });
  } catch (error) {
    for (const path of copied) {
      try {
        await removeQuizImageObject(path);
      } catch {
        /* Preserve the original error; cleanup may be retried by Storage maintenance. */
      }
    }
    throw error;
  }
}
export async function runWeeklyQuizzes(courseId?: number, now = new Date()) {
  const db = getDb(),
    window = weeklyQuizWindow(now),
    condition = await eligibility(db, window);
  const eligible = await db
    .select(fields)
    .from(courses)
    .where(courseId ? and(condition, eq(courses.id, courseId)) : condition)
    .orderBy(asc(courses.id));
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(and(eq(roles.name, "admin"), eq(users.isActive, true)))
    .orderBy(asc(users.id))
    .limit(1);
  const results: WeeklyCourseReadiness[] = [];
  for (const course of eligible) {
    try {
      if (!admin)
        throw new QuizAuthoringError(
          409,
          "No active administrator is available to own automatic quizzes.",
        );
      results.push(await generateCourse(course, window, admin.id, now));
    } catch (error) {
      // Persist a safe, actionable flag and continue other courses. Never expose DB/Storage secrets.
      const row = {
        ...empty(course),
        status: "error" as const,
        message:
          error instanceof QuizAuthoringError
            ? error.message
            : "Generation failed for this course. Check server logs and retry.",
      };
      const values = {
        courseId: course.id,
        weekStart: window.weekStart,
        status: row.status,
        message: row.message,
        checkedAt: now,
      };
      try {
        await db
          .insert(weeklyQuizReleases)
          .values(values)
          .onConflictDoUpdate({
            target: [weeklyQuizReleases.courseId, weeklyQuizReleases.weekStart],
            set: values,
          });
      } catch {
        /* A flag write must not stop the remaining independent course checks. */
      }
      console.error("Weekly quiz generation failed", {
        courseId: course.id,
        weekStart: window.weekStart,
      });
      results.push(row);
    }
  }
  return { weekStart: window.weekStart, results };
}
