import { describe, expect, it, vi } from "vitest";
import { guardCoursePublication } from "./quiz-publication";
import type { Db } from "@/lib/db";
const course = {
  id: 2,
  quizType: "course",
  courseId: 3,
  weekStart: "2026-11-28",
  automaticWeekly: false,
};
function mock(conflict = false) {
  const order: string[] = [];
  const db = {
    execute: vi.fn(async () => {
      order.push("lock");
    }),
    select: vi.fn(() => {
      order.push("check");
      return {
        from: () => ({
          where: () => ({ limit: async () => (conflict ? [{ id: 8 }] : []) }),
        }),
      };
    }),
  };
  return { db: db as unknown as Pick<Db, "execute" | "select">, order };
}
describe("course publication serialization", () => {
  it("acquires generator's lock before checking competing publications", async () => {
    const { db, order } = mock();
    await guardCoursePublication(db, course);
    expect(order).toEqual(["lock", "check"]);
  });
  it("rejects manual publication when an automatic quiz is already active", async () => {
    const { db } = mock(true);
    await expect(guardCoursePublication(db, course)).rejects.toThrow(
      "automatic Course Quiz is already published",
    );
  });
  it("rejects automatic restoration when a manual quiz is active", async () => {
    const { db } = mock(true);
    await expect(
      guardCoursePublication(db, { ...course, automaticWeekly: true }),
    ).rejects.toThrow("manual Course Quiz is already published");
  });
  it("does not change Topic or JAMB publication", async () => {
    const { db, order } = mock(true);
    await guardCoursePublication(db, { ...course, quizType: "topic" });
    await guardCoursePublication(db, { ...course, courseId: null });
    expect(order).toEqual([]);
  });
});
