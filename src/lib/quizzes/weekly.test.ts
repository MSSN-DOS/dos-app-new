import { describe, expect, it } from "vitest";
import { chooseCumulativePool, chooseWeeklyPool, weeklyQuizWindow } from "./weekly";

describe("Saturday publishing window in Africa/Lagos", () => {
  it("opens exactly Friday23UTC and uses the preceding7days", () => {
    const before = weeklyQuizWindow(new Date("2026-11-27T22:59:59Z"));
    expect(before.due).toBe(false);
    expect(before.weekStart).toBe("2026-11-28");
    const open = weeklyQuizWindow(new Date("2026-11-27T23:00:00Z"));
    expect(open.due).toBe(true);
    expect(open.sourceStart.toISOString()).toBe("2026-11-20T23:00:00.000Z");
    expect(open.sourceEnd.toISOString()).toBe("2026-11-27T23:00:00.000Z");
  });
  it("keeps Sunday on the same quiz week and advances Monday", () => {
    expect(weeklyQuizWindow(new Date("2026-11-29T22:59:59Z"))).toMatchObject({
      due: true,
      weekStart: "2026-11-28",
    });
    expect(weeklyQuizWindow(new Date("2026-11-29T23:00:00Z"))).toMatchObject({
      due: false,
      weekStart: "2026-12-05",
    });
  });
});
const candidate = (
  id: number,
  current = true,
  signature = String(id),
  questionType = "options",
) => ({ id, current, signature, questionType, sourceQuizId: 10 });
describe("weekly objective question pool", () => {
  it("retains more than50 current questions for independent sampling", () => {
    const rows = Array.from({ length: 90 }, (_, i) => candidate(i));
    expect(chooseWeeklyPool(rows)).toHaveLength(90);
  });
  it("does not dilute a sufficient current pool with historical material", () => {
    const rows = [
      ...Array.from({ length: 60 }, (_, i) => candidate(i)),
      candidate(99, false),
    ];
    expect(chooseWeeklyPool(rows)).toHaveLength(60);
    expect(chooseWeeklyPool(rows).every((row) => row.current)).toBe(true);
  });
  it("supplements a short current pool with historical questions", () => {
    expect(chooseWeeklyPool([candidate(1), candidate(2, false)])).toHaveLength(2);
  });
  it("deduplicates independent copies by content and prefers current release", () => {
    const result = chooseWeeklyPool([
      candidate(1, false, "same"),
      candidate(2, true, "same"),
      candidate(3, true, "different"),
    ]);
    expect(result.map((row) => row.id)).toEqual([2, 3]);
  });
  it("excludes manually graded essays and caps the pool", () => {
    expect(chooseWeeklyPool([candidate(1, true, "essay", "essay")])).toHaveLength(0);
    expect(
      chooseWeeklyPool(Array.from({ length: 700 }, (_, i) => candidate(i))),
    ).toHaveLength(500);
  });
});

describe("cumulative frozen pool", () => {
  it("retains old topics while prioritising manual course duplicates", () => {
    const rows = Array.from({ length: 600 }, (_, i) => ({
      id: i + 1,
      sourceQuizId: 1,
      current: false,
      signature: String(i),
      questionType: "options",
      topicId: i === 599 ? 7 : null,
      coursePriority: false,
    }));
    rows.unshift({ ...rows[0], id: 900, coursePriority: true });
    const pool = chooseCumulativePool(rows);
    expect(pool).toHaveLength(500);
    expect(pool.some((row) => row.topicId === 7)).toBe(true);
    expect(pool.some((row) => row.id === 900)).toBe(true);
    expect(pool.some((row) => row.id === 1)).toBe(false);
  });
  it("requires admin review above fifty eligible topics", () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({
      id: i,
      sourceQuizId: 1,
      current: false,
      signature: String(i),
      questionType: "options",
      topicId: i,
      coursePriority: false,
    }));
    expect(() => chooseCumulativePool(rows)).toThrow(/50/);
  });
});
