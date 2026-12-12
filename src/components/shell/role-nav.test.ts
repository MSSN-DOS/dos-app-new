import { describe, expect, it } from "vitest";
import { isStudentNavActive } from "./role-nav";

describe("student navigation context", () => {
  it("keeps History active during answer review in all student nav layouts", () => {
    expect(isStudentNavActive("/quizzes/51/review/102", "/history")).toBe(true);
    expect(isStudentNavActive("/quizzes/51/review/102", "/dashboard")).toBe(false);
    expect(isStudentNavActive("/quizzes/51/review/102", "/resources")).toBe(false);
  });
  it("does not mark a live quiz attempt or unrelated prefix as History", () => {
    expect(isStudentNavActive("/quizzes/51/attempt", "/history")).toBe(false);
    expect(isStudentNavActive("/history-other", "/history")).toBe(false);
    expect(isStudentNavActive("/history", "/history")).toBe(true);
    expect(isStudentNavActive("/resources/7", "/resources")).toBe(true);
    expect(isStudentNavActive("/dashboard", "/dashboard")).toBe(true);
  });
});
