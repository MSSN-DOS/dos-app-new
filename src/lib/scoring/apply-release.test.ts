import { describe, expect, it, vi } from "vitest";
import {
  makeDbMock,
  stubSelect,
  stubDelete,
  type DbMock,
} from "@/lib/testing/route-test";
import type { Db } from "@/lib/db";
import { cgpaRecords, postUtmeScores } from "@/lib/db/schema";
import { recomputeWeeklyScores } from "./apply-release";
function scenario(
  scores: Record<string, unknown>[],
  released = scores.map((s) => ({
    userId: s.userId,
    quizId: s.quizId,
    score: s.bestScore,
  })),
) {
  const db = makeDbMock();
  stubSelect(db, [released, scores]);
  stubDelete(db, null);
  const values = vi.fn();
  db.insert.mockImplementation((table) => ({
    values: (rows: unknown) => {
      values(table, rows);
      return { onConflictDoUpdate: vi.fn().mockResolvedValue([]) };
    },
  }));
  return { db, values };
}
const row = {
  userId: 8,
  quizId: 1,
  quizType: "course",
  courseId: 7,
  jambSubjectId: null,
  bestScore: "80",
  isTest: false,
  excludedFromScoring: false,
};
const run = (db: DbMock) => recomputeWeeklyScores(db as unknown as Db, [8], "2026-12-05");
describe("official score removal", () => {
  it("excludes removed, test, topic and held scores while retaining real course results", async () => {
    const { db, values } = scenario([
      row,
      { ...row, quizId: 2, excludedFromScoring: true, bestScore: "10" },
      { ...row, quizId: 3, isTest: true },
      { ...row, quizId: 4, quizType: "topic" },
    ]);
    expect(await run(db)).toEqual({ cgpaUsers: 1, postUtmeUsers: 0 });
    expect(values).toHaveBeenCalledWith(cgpaRecords, [
      { userId: 8, weekStart: "2026-12-05", cgpaValue: "4.00" },
    ]);
  });
  it("uses the highest released attempt, never a newer held personal best", async () => {
    const { db, values } = scenario(
      [{ ...row, bestScore: "100" }],
      [
        { userId: 8, quizId: 1, score: "40" },
        { userId: 8, quizId: 1, score: "60" },
      ],
    );
    await run(db);
    expect(values).toHaveBeenCalledWith(cgpaRecords, [
      { userId: 8, weekStart: "2026-12-05", cgpaValue: "3.00" },
    ]);
  });
  it("does not count a held personal best toward released Post-UTME", async () => {
    const { db, values } = scenario(
      [{ ...row, courseId: null, jambSubjectId: 3, bestScore: "100" }],
      [{ userId: 8, quizId: 1, score: "60" }],
    );
    await run(db);
    expect(values).toHaveBeenCalledWith(postUtmeScores, [
      {
        userId: 8,
        weekStart: "2026-12-05",
        rawScore: "60.00",
        convertedScore50: "60.00",
      },
    ]);
  });
  it("clears stale aggregates when the last eligible score is removed", async () => {
    const { db, values } = scenario([{ ...row, excludedFromScoring: true }]);
    expect(await run(db)).toEqual({ cgpaUsers: 0, postUtmeUsers: 0 });
    expect(db.delete.mock.calls.map(([table]) => table)).toEqual([
      cgpaRecords,
      postUtmeScores,
    ]);
    expect(values).not.toHaveBeenCalled();
  });
  it("does not count a held result", async () => {
    const { db, values } = scenario([row], []);
    await run(db);
    expect(values).not.toHaveBeenCalled();
  });
  it("restores original released results and does not alter best scores", async () => {
    const { db, values } = scenario([row]);
    await run(db);
    expect(values).toHaveBeenCalledWith(cgpaRecords, expect.any(Array));
    expect(db.update).not.toHaveBeenCalled();
  });
});
