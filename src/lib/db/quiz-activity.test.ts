import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeDbMock, stubSelect, type DbMock } from "@/lib/testing/route-test";
const getDb = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ getDb }));
import { getQuizActivity, listQuizActivity } from "./quiz-activity";
let db: DbMock;
beforeEach(() => {
  db = makeDbMock();
  getDb.mockReturnValue(db);
});
describe("Quiz activity queries", () => {
  it("keeps aggregate totals independent of the paginated quiz rows", async () => {
    stubSelect(db, [
      [{ total: 12, submissions: 80, pending: 20, released: 60 }],
      Array.from({ length: 12 }, (_, i) => ({ id: i + 1 })),
    ]);
    const result = await listQuizActivity({
      search: "",
      type: "all",
      status: "all",
      page: 2,
      pageSize: 5,
    });
    expect(result.data).toEqual([{ id: 6 }, { id: 7 }, { id: 8 }, { id: 9 }, { id: 10 }]);
    expect(result.meta).toEqual({ page: 2, pageSize: 5, total: 12, totalPages: 3 });
    expect(result.summary).toEqual({ submissions: 80, pending: 20, released: 60 });
  });
  it("clamps a stale page when matching quizzes disappear", async () => {
    stubSelect(db, [
      [{ total: 1, submissions: 2, pending: 0, released: 2 }],
      [{ id: 7 }],
    ]);
    const result = await listQuizActivity({
      search: "",
      type: "all",
      status: "released",
      page: 4,
      pageSize: 10,
    });
    expect(result.meta.page).toBe(1);
    expect(result.data).toEqual([{ id: 7 }]);
  });
  it("groups attempts under their owners and resolves recorded release actors", async () => {
    stubSelect(db, [
      [{ id: 48, students: 2 }],
      [
        { userId: 7, fullName: "Student A", identifier: "A" },
        { userId: 8, fullName: "Student B", identifier: "B" },
      ],
      [
        { id: 1, userId: 7, number: 1, score: "40" },
        { id: 2, userId: 7, number: 2, score: "80" },
        { id: 3, userId: 8, number: 1, score: "90" },
      ],
      [
        {
          events: [
            {
              action: "release",
              at: "2026-12-01T10:00:00Z",
              actorId: 1,
              releasedCount: 3,
            },
          ],
        },
      ],
      [{ id: 1, name: "Admin A" }],
    ]);
    const result = await getQuizActivity(48, 1, 10);
    expect(result.data.participants[0].attempts.map((a) => a.id)).toEqual([1, 2]);
    expect(result.data.participants[1].attempts.map((a) => a.id)).toEqual([3]);
    expect(result.data.history).toEqual([
      { action: "release", at: "2026-12-01T10:00:00Z", actor: "Admin A", count: 3 },
    ]);
    expect(result.data.historyAvailable).toBe(true);
  });
  it("does not invent release history for legacy results", async () => {
    stubSelect(db, [[{ id: 48, students: 0 }], [], [{ events: [] }]]);
    const result = await getQuizActivity(48, 1, 10);
    expect(result.data.historyAvailable).toBe(false);
    expect(result.data.history).toEqual([]);
    expect(result.data.participants).toEqual([]);
  });
  it("returns 404 for a missing quiz", async () => {
    stubSelect(db, [[]]);
    await expect(getQuizActivity(999, 1, 10)).rejects.toMatchObject({ status: 404 });
  });
});
