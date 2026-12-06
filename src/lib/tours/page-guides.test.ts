import { describe, expect, it } from "vitest";
import { learnerGuideFor, teacherGuideFor } from "./page-guides";

describe("role page guides", () => {
  it.each([
    "/teacher",
    "/teacher/topics",
    "/teacher/quizzes",
    "/teacher/quizzes/48",
    "/teacher/results",
    "/teacher/results/48",
    "/teacher/resources",
  ])("covers teacher route %s", (path) => {
    const guide = teacherGuideFor(path);
    expect(guide?.steps.length).toBeGreaterThanOrEqual(4);
    expect(guide?.key).toMatch(/^teacher\..+\.v2$/);
  });
  it.each([
    "/dashboard",
    "/history",
    "/resources",
    "/quizzes/48/attempt",
    "/quizzes/48/review/7",
  ])("separates learner tracks on %s", (path) => {
    expect(learnerGuideFor(path, "student")?.key).toMatch(/^student\./);
    expect(learnerGuideFor(path, "aspirant")?.key).toMatch(/^aspirant\./);
  });
  it("does not interrupt an attempt or review with automatic guidance", () => {
    for (const role of ["student", "aspirant"] as const) {
      expect(learnerGuideFor("/quizzes/48/attempt", role)?.autoStart).toBe(false);
      expect(learnerGuideFor("/quizzes/48/review/7", role)?.autoStart).toBe(false);
    }
    expect(JSON.stringify(learnerGuideFor("/quizzes/48/attempt", "student"))).toContain(
      "timer continues",
    );
  });
  it("explains the cumulative weekend quiz only to students", () => {
    const student = JSON.stringify(learnerGuideFor("/dashboard", "student"));
    expect(student).toContain("Saturday and Sunday");
    expect(student).toContain("Course questions take priority");
    expect(student).toContain("same saved selection");
    expect(JSON.stringify(learnerGuideFor("/dashboard", "aspirant"))).not.toContain(
      "Weekend Course Quizzes",
    );
  });
  it("describes the current editor instead of the removed question bank", () => {
    const builder = JSON.stringify(teacherGuideFor("/teacher/quizzes/48"));
    expect(builder).toContain("Bulk paste questions");
    expect(builder).toContain("nested");
    expect(builder).not.toMatch(/Available bank|Attached tab|permanent/);
  });
  it("does not match unrelated routes or invalid quiz IDs", () => {
    expect(teacherGuideFor("/teacher/quizzes/new")).toBeNull();
    expect(learnerGuideFor("/account/password", "student")).toBeNull();
  });
});
