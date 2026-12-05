import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeDbMock, stubSelect, stubTransaction } from "@/lib/testing/route-test";
import { quizzes, weeklyQuizReleases } from "./schema";
import { changeQuizRemoval, quizRemovalImpact } from "./quiz-removal";
const mocks = vi.hoisted(() => ({ db: vi.fn(), recompute: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
vi.mock("@/lib/scoring/apply-release", () => ({
  recomputeWeeklyScores: mocks.recompute,
}));
const db = makeDbMock();
const quiz = {
  id: 5,
  title: "Demo quiz",
  builderRevision: 3,
  removedAt: null,
  excludedFromScoring: false,
  isTest: false,
  lifecycleAudit: [],
  courseId: 7,
  weekStart: "2026-12-05",
  automaticWeekly: false,
};
const input = {
  action: "remove" as const,
  title: quiz.title,
  reason: "Test content only",
  revision: 3,
};
const values = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  mocks.db.mockReturnValue(db);
  stubTransaction(db, db);
  stubSelect(db, [[quiz], [quiz], [{ userId: 8 }, { userId: 8 }, { userId: 9 }]]);
  db.update.mockImplementation(() => ({
    set: (data: unknown) => {
      values(data);
      return { where: vi.fn().mockResolvedValue([]) };
    },
  }));
});
describe("quiz recovery", () => {
  it("removes without deleting content or attempts, audits and recomputes unique students", async () => {
    await changeQuizRemoval(5, 1, input);
    expect(db.delete).not.toHaveBeenCalled();
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "draft",
        excludedFromScoring: true,
        removedAt: expect.any(Date),
        lifecycleAudit: [
          expect.objectContaining({ actorId: 1, action: "remove", reason: input.reason }),
        ],
      }),
    );
    expect(mocks.recompute).toHaveBeenCalledWith(db, [8, 9], quiz.weekStart);
  });
  it("archives with official scores untouched", async () => {
    await changeQuizRemoval(5, 1, { ...input, action: "archive" });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ removedAt: null, excludedFromScoring: false }),
    );
    expect(mocks.recompute).not.toHaveBeenCalled();
    expect(db.delete).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    "restores eligibility without publishing, test=%s",
    async (isTest) => {
      const removed = {
        ...quiz,
        isTest,
        removedAt: new Date(),
        excludedFromScoring: true,
      };
      stubSelect(db, [[removed], [removed], [{ userId: 8 }]]);
      await changeQuizRemoval(5, 1, { ...input, action: "restore" });
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "draft",
          removedAt: null,
          excludedFromScoring: isTest,
        }),
      );
      expect(mocks.recompute).toHaveBeenCalledTimes(isTest ? 0 : 1);
    },
  );
  it("does not restore through the wrong action or accept stale confirmation", async () => {
    for (const body of [
      { ...input, revision: 2 },
      { ...input, title: "Other" },
      { ...input, action: "restore" as const },
    ]) {
      await expect(changeQuizRemoval(5, 1, body)).rejects.toMatchObject({ status: 409 });
      expect(db.update).not.toHaveBeenCalled();
      stubSelect(db, [[quiz], [quiz]]);
    }
  });
  it("propagates recompute failure to roll back transaction", async () => {
    mocks.recompute.mockRejectedValue(new Error("Failed recompute"));
    await expect(changeQuizRemoval(5, 1, input)).rejects.toThrow("Failed recompute");
  });
  it("flags automatic pool for review without deleting or changing its questions", async () => {
    const automatic = { ...quiz, automaticWeekly: true };
    stubSelect(db, [[automatic], [automatic], []]);
    await changeQuizRemoval(5, 1, input);
    expect(db.update.mock.calls.map(([table]) => table)).toEqual([
      quizzes,
      weeklyQuizReleases,
    ]);
    expect(db.delete).not.toHaveBeenCalled();
  });
  it("provides counts and retained history without student identities", async () => {
    stubSelect(db, [[quiz], [{ students: 2, attempts: 4, released: 1 }]]);
    expect(await quizRemovalImpact(5)).toMatchObject({
      students: 2,
      attempts: 4,
      released: 1,
      snapshotsPreserved: true,
      revision: 3,
    });
  });
});
