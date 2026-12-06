import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  access: vi.fn(),
  run: vi.fn(),
  eligible: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
vi.mock("@/lib/quizzes/access", () => ({ studentCanAccessQuiz: mocks.access }));
vi.mock("./weekly-quizzes", () => ({
  runWeeklyQuizzes: mocks.run,
  weeklyCourseEligibility: mocks.eligible,
}));
import { startStudentWeeklyCourse, studentWeeklyCourses } from "./student-weekly-quizzes";
import type { AuthContext } from "@/lib/auth/guard";
import { makeDbMock, stubSelect } from "@/lib/testing/route-test";
import { sql } from "drizzle-orm";
const auth = { userId: 1, roleId: 3, roleName: "student" } as AuthContext;
const saturday = new Date("2026-12-04T23:00:00Z");
beforeEach(() => {
  vi.clearAllMocks();
  const db = makeDbMock();
  stubSelect(db, [[]]);
  mocks.db.mockReturnValue(db);
  mocks.access.mockResolvedValue(true);
  mocks.run.mockResolvedValue({ results: [{ quizId: 7, status: "generated" }] });
  mocks.eligible.mockResolvedValue(sql`true`);
});
describe("student on-demand service", () => {
  it.each(["2026-12-04T22:59:59Z", "2026-12-06T23:00:00Z"])(
    "rejects weekday starts at WAT boundary %s",
    async (time) => {
      await expect(
        startStudentWeeklyCourse(2, auth, new Date(time)),
      ).rejects.toMatchObject({ status: 409 });
      expect(mocks.db).not.toHaveBeenCalled();
      expect(mocks.run).not.toHaveBeenCalled();
    },
  );
  it("does not expose the banner outside the weekend or generate on listing", async () => {
    expect(
      (await studentWeeklyCourses(auth, new Date("2026-12-04T22:59:59Z"))).open,
    ).toBe(false);
    expect(mocks.db).not.toHaveBeenCalled();
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("checks access before any generation", async () => {
    mocks.access.mockResolvedValue(false);
    await expect(startStudentWeeklyCourse(2, auth, saturday)).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("starts from one shared quiz identity", async () => {
    expect(await startStudentWeeklyCourse(2, auth, saturday)).toEqual({ quizId: 7 });
    expect(mocks.run).toHaveBeenCalledWith(2, saturday);
    expect(mocks.access).toHaveBeenCalledWith(expect.anything(), 1, {
      courseId: 2,
      jambSubjectId: null,
    });
  });
  it("reports missing sources and inactive offerings", async () => {
    mocks.run.mockResolvedValue({
      results: [{ status: "missing", message: "No sources" }],
    });
    await expect(startStudentWeeklyCourse(2, auth, saturday)).rejects.toMatchObject({
      status: 409,
      message: "No sources",
    });
    mocks.run.mockResolvedValue({ results: [] });
    await expect(startStudentWeeklyCourse(2, auth, saturday)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("resumes without regenerating the frozen shared pool", async () => {
    const db = makeDbMock();
    stubSelect(db, [[{ quizId: 7 }]]);
    mocks.db.mockReturnValue(db);
    expect(await startStudentWeeklyCourse(2, auth, saturday)).toEqual({ quizId: 7 });
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("lists scoped courses without writing or starting attempts", async () => {
    const db = makeDbMock();
    mocks.db.mockReturnValue(db);
    stubSelect(db, [
      [{ departmentId: 7, levelId: 4, facultyId: 2 }],
      [{ id: 2, code: "MME471", title: "Metal Forming" }],
      [{ id: 7, courseId: 2, status: "draft" }],
      [{ quizId: 7, submittedAt: null }],
    ]);
    const result = await studentWeeklyCourses(auth, saturday);
    expect(result.open).toBe(true);
    expect(result.courses).toEqual([
      { id: 2, code: "MME471", title: "Metal Forming", state: "resume" },
    ]);
    expect(db.insert).not.toHaveBeenCalled();
    expect(mocks.run).not.toHaveBeenCalled();
  });
});
