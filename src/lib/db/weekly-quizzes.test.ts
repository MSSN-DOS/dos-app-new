import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const getDb = vi.hoisted(() => vi.fn());
const storage = vi.hoisted(() => ({ copy: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb }));
vi.mock("@/lib/semester", () => ({
  getActiveSemester: vi.fn().mockResolvedValue("harmattan"),
}));
vi.mock("@/lib/storage/supabase-storage", () => ({
  copyQuizImageObject: storage.copy,
  removeQuizImageObject: storage.remove,
}));
import { readWeeklyReadiness, runWeeklyQuizzes } from "./weekly-quizzes";

const saturday = new Date("2026-11-28T00:00:00Z");
const course = {
  id: 1,
  code: "MME471",
  title: "Metal Forming",
  sessionId: 1,
  levelId: 4,
  semester: "harmattan",
  scopeType: "department",
  departmentId: 7,
  facultyId: null,
};
const question = {
  id: 10,
  questionType: "options",
  bodyRichText: "<p>Which force draws the workpiece?</p>",
  reasonRichText: "",
  numericAnswer: null,
  numericTolerance: 0,
  numericUnit: "",
  passageId: null,
  status: "published",
};
const optionRows = [
  { questionId: 10, optionText: "Friction", isCorrect: true, sortOrder: 0 },
  { questionId: 10, optionText: "Gravity", isCorrect: false, sortOrder: 1 },
];
function source(current = true, q: Data = question) {
  return {
    sourceQuizId: 20,
    sourceType: "topic",
    sourceCourseId: 1,
    released: new Date(current ? "2026-11-24T00:00:00Z" : "2026-11-01T00:00:00Z"),
    question: q,
  };
}
type Data = Record<string, unknown>;
let sourcePassages: Data[];
let gapRows: Data[];
let whereBindings: { sql: string; params: unknown[] }[] = [];
let courses: Data[],
  existing: Record<number, Data[]>,
  sources: Record<number, Data[]>,
  releases: Record<number, Data>,
  inserts: { table: string; value: Data }[],
  whereQueries: string[],
  failTable: string | null,
  activeCourse: number,
  nextId: number;
function database() {
  const db = {
    select: (fields?: Data) => {
      let table = "";
      const rows = () => {
        if (table === "academic_sessions") return [{ id: 1 }];
        if (table === "courses")
          return fields && "total" in fields ? [{ total: courses.length }] : courses;
        if (table === "users") return [{ id: 99 }];
        if (table === "weekly_quiz_releases")
          return releases[activeCourse] ? [releases[activeCourse]] : [];
        if (table === "quizzes") {
          if (fields && "sourceQuizId" in fields) return sources[activeCourse] ?? [];
          if (fields && "quizzes" in fields) return [{ quizzes: 2, questions: 12 }];
          return existing[activeCourse] ?? [];
        }
        if (table === "question_options") return optionRows;
        if (table === "question_blanks") return gapRows;
        if (table === "passages") return sourcePassages;
        if (table === "quiz_images") return [{ objectPath: "quizzes/20/image.png" }];
        return [];
      };
      const chain = {
        from: (t: Parameters<typeof getTableName>[0]) => {
          table = getTableName(t);
          return chain;
        },
        innerJoin: () => chain,
        leftJoin: () => chain,
        where: (condition: Parameters<PgDialect["sqlToQuery"]>[0]) => {
          const compiled = new PgDialect().sqlToQuery(condition);
          whereQueries.push(compiled.sql);
          whereBindings.push(compiled);
          return chain;
        },
        orderBy: () => chain,
        limit: () => chain,
        offset: () => chain,
        then: (
          resolve: (value: Data[]) => unknown,
          reject?: (reason: unknown) => unknown,
        ) => Promise.resolve(rows()).then(resolve, reject),
      };
      return chain;
    },
    insert: (table: Parameters<typeof getTableName>[0]) => ({
      values: (value: Data | Data[]) => {
        const name = getTableName(table);
        if (name === failTable) throw new Error("Synthetic database write failure");
        for (const row of Array.isArray(value) ? value : [value])
          inserts.push({ table: name, value: row });
        const saved = { id: nextId++, ...(!Array.isArray(value) ? value : {}) };
        if (name === "quizzes")
          existing[activeCourse] = [...(existing[activeCourse] ?? []), saved];
        const promise = Promise.resolve([]);
        return Object.assign(promise, {
          returning: async () => [saved],
          onConflictDoUpdate: async () => {
            if (name === "weekly_quiz_releases" && !Array.isArray(value))
              releases[activeCourse] = value;
            return [];
          },
        });
      },
    }),
    transaction: async (run: (tx: unknown) => Promise<unknown>) => {
      const before = structuredClone({ existing, releases });
      try {
        return await run(db);
      } catch (error) {
        existing = before.existing;
        releases = before.releases;
        throw error;
      }
    },
    execute: vi.fn().mockImplementation(async (statement) => {
      const query = new PgDialect().sqlToQuery(statement);
      activeCourse = Number(query.params.at(-1));
      return [];
    }),
  };
  return db;
}
beforeEach(() => {
  whereBindings = [];
  vi.clearAllMocks();
  sourcePassages = [];
  gapRows = [];
  courses = [course];
  existing = {};
  sources = { 1: [source()] };
  releases = {};
  inserts = [];
  whereQueries = [];
  failTable = null;
  activeCourse = 1;
  nextId = 100;
  storage.copy.mockResolvedValue(undefined);
  storage.remove.mockResolvedValue(undefined);
  getDb.mockReturnValue(database());
});
describe("weekly generator transactions", () => {
  it("copies validated questions independently and is idempotent on rerun", async () => {
    const first = await runWeeklyQuizzes(undefined, saturday);
    expect(first.results[0]).toMatchObject({
      status: "generated",
      questionCount: 1,
      poolSize: 1,
      currentWeekCount: 1,
    });
    const generated = inserts.find((x) => x.table === "quizzes")?.value;
    expect(generated).toMatchObject({
      automaticWeekly: true,
      status: "published",
      createdBy: 99,
      questionCount: 1,
    });
    expect(inserts.find((x) => x.table === "questions")?.value).toMatchObject({
      builderQuizId: 100,
      courseId: 1,
      topicId: null,
      status: "published",
    });
    expect(inserts.find((x) => x.table === "quiz_questions")?.value).toMatchObject({
      quizId: 100,
      marks: 1,
    });
    const count = inserts.filter((x) => x.table === "quizzes").length;
    await runWeeklyQuizzes(undefined, saturday);
    expect(inserts.filter((x) => x.table === "quizzes")).toHaveLength(count);
    expect(whereQueries.some((sql) => sql.includes('"quizzes"."course_id"'))).toBe(true);
  });
  it("freezes a larger pool while advertising only the per-attempt target", async () => {
    sources[1] = Array.from({ length: 60 }, (_, index) =>
      source(true, {
        ...question,
        id: 1000 + index,
        questionType: "fill_in_gap",
        bodyRichText: `<p>Calculate value ${index}: [gap].</p>`,
      }),
    );
    gapRows = Array.from({ length: 60 }, (_, index) => ({
      questionId: 1000 + index,
      acceptedAnswer: String(index),
      sortOrder: 0,
    }));
    const result = await runWeeklyQuizzes(undefined, saturday);
    expect(result.results[0]).toMatchObject({
      status: "generated",
      questionCount: 50,
      poolSize: 60,
      currentWeekCount: 60,
    });
    expect(inserts.filter((row) => row.table === "quiz_questions")).toHaveLength(60);
    expect(inserts.find((row) => row.table === "quizzes")?.value).toMatchObject({
      questionCount: 50,
    });
  });
  it("clones shared passage text with a legacy null title and retains the question relationship", async () => {
    sourcePassages = [
      { id: 40, title: null, bodyRichText: "<p>Read this passage about rolling.</p>" },
    ];
    sources[1] = [source(true, { ...question, passageId: 40 })];
    const result = await runWeeklyQuizzes(undefined, saturday);
    expect(result.results[0].status).toBe("generated");
    expect(inserts.find((row) => row.table === "passages")?.value).toMatchObject({
      builderQuizId: 100,
      bodyRichText: "<p>Read this passage about rolling.</p>",
    });
    expect(inserts.find((row) => row.table === "questions")?.value).toMatchObject({
      passageId: 101,
    });
  });
  it("includes manual quizzes as sources and leaves manual drafts untouched", async () => {
    existing[1] = [
      { id: 88, status: "draft", automaticWeekly: false },
      { id: 89, status: "published", automaticWeekly: false, questionCount: 12 },
    ];
    const result = await runWeeklyQuizzes(undefined, saturday);
    expect(result.results[0]).toMatchObject({
      status: "generated",
      questionCount: 1,
      draftQuizCount: 1,
    });
    expect(inserts.filter((x) => x.table === "quizzes")).toHaveLength(1);
    expect(existing[1][0]).toMatchObject({ id: 88, status: "draft" });
  });
  it("uses cumulative historical sources and never publishes an empty pool", async () => {
    sources[1] = [source(false)];
    expect((await runWeeklyQuizzes(undefined, saturday)).results[0]).toMatchObject({
      status: "generated",
      currentWeekCount: 0,
      poolSize: 1,
    });
    existing = {};
    sources[1] = [];
    inserts = [];
    expect((await runWeeklyQuizzes(undefined, saturday)).results[0].status).toBe(
      "missing",
    );
    expect(inserts.some((x) => x.table === "quizzes")).toBe(false);
  });
  it("does not freeze an incomplete week before Saturday", async () => {
    const result = await runWeeklyQuizzes(undefined, new Date("2026-11-27T22:00:00Z"));
    expect(result.results[0].status).toBe("pending");
    expect(inserts.some((x) => x.table === "quizzes")).toBe(false);
  });
  it("cleans copied images after a failed clone and isolates the next course", async () => {
    const image =
      '<p>Question <img data-storage-path="quizzes/20/image.png" src="quizzes/20/image.png"></p>';
    sources[1] = [source(true, { ...question, bodyRichText: image })];
    courses = [course, { ...course, id: 2, code: "MME472" }];
    sources[2] = [];
    failTable = "questions";
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runWeeklyQuizzes(undefined, saturday);
    expect(result.results.map((row) => row.status)).toEqual(["error", "missing"]);
    expect(storage.copy).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith(storage.copy.mock.calls[0][1]);
    expect(existing[1] ?? []).toHaveLength(0);
    expect(result.results[0].message).not.toContain("Synthetic");
    warn.mockRestore();
  });
  it("does not copy unregistered source images", async () => {
    sources[1] = [
      source(true, {
        ...question,
        bodyRichText:
          '<p>Question<img data-storage-path="quizzes/21/missing.png" src="quizzes/21/missing.png"></p>',
      }),
    ];
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runWeeklyQuizzes(undefined, saturday);
    expect(result.results[0]).toMatchObject({ status: "error" });
    expect(storage.copy).not.toHaveBeenCalled();
    expect(existing[1] ?? []).toHaveLength(0);
    warn.mockRestore();
  });
  it("does not report an unpublished automatic quiz as ready from its old release record", async () => {
    existing[1] = [
      { id: 100, status: "draft", automaticWeekly: true, questionCount: 50 },
    ];
    releases[1] = {
      status: "generated",
      quizId: 100,
      questionCount: 50,
      poolSize: 90,
      currentWeekCount: 90,
      sourceQuizCount: 2,
      message: null,
    };
    const result = await readWeeklyReadiness(1, 10, saturday);
    expect(result.data[0]).toMatchObject({
      status: "error",
      quizId: 100,
      questionCount: 0,
    });
  });
  it("does not treat a deleted quiz's audit record as published coverage", async () => {
    releases[1] = {
      status: "manual",
      quizId: null,
      questionCount: 50,
      poolSize: 0,
      currentWeekCount: 0,
      sourceQuizCount: 0,
      message: null,
    };
    const result = await readWeeklyReadiness(1, 10, saturday);
    expect(result.data[0]).toMatchObject({
      status: "pending",
      quizId: null,
      questionCount: 0,
    });
  });
  it("reports existing published topic counts before generation", async () => {
    const result = await readWeeklyReadiness(1, 10, new Date("2026-11-26T12:00:00Z"));
    expect(result.data[0]).toMatchObject({
      status: "pending",
      sourceQuizCount: 2,
      currentWeekCount: 12,
    });
    expect(result.meta).toMatchObject({ page: 1, total: 1 });
    expect(inserts).toHaveLength(0);
  });
});

describe("PostgreSQL timestamp parameter encoding", () => {
  it.each(["generation", "readiness"])(
    "encodes %s coalesce boundaries as strings for postgres-js",
    async (mode) => {
      if (mode === "generation") await runWeeklyQuizzes(undefined, saturday);
      else await readWeeklyReadiness(1, 10, saturday);
      const filters = whereBindings.filter((query) => query.sql.includes("coalesce"));
      expect(filters.length).toBeGreaterThan(0);
      expect(
        filters.flatMap((query) => query.params).some((value) => value instanceof Date),
      ).toBe(false);
      expect(filters.flatMap((query) => query.params)).toContain(
        "2026-11-28T00:00:00.000Z",
      );
    },
  );
});

it("freezes topic provenance and course-priority IDs once per shared release", async () => {
  sources[1] = [
    { ...source(false), sourceType: "course" },
    {
      ...source(false, {
        ...question,
        id: 11,
        questionType: "fill_in_gap",
        bodyRichText: "<p>Value [gap]</p>",
      }),
      sourceTopicId: 2,
    },
  ];
  gapRows = [{ questionId: 11, acceptedAnswer: "2", blankIndex: 0 }];
  const result = await runWeeklyQuizzes(1, saturday);
  expect(result.results[0]).toMatchObject({
    status: "generated",
    poolSize: 2,
    questionCount: 2,
  });
  expect(
    inserts
      .filter((row) => row.table === "questions")
      .some((row) => row.value.topicId === 2),
  ).toBe(true);
  expect(releases[1].selectionMetadata).toMatchObject({
    policy: "cumulative-course-first",
    topicIds: [2],
  });
  expect(
    (releases[1].selectionMetadata as { courseQuestionIds: number[] }).courseQuestionIds,
  ).toHaveLength(1);
  expect((getDb() as ReturnType<typeof database>).execute).toHaveBeenCalled();
});
