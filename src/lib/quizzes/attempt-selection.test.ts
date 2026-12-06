import { describe, expect, it } from "vitest";
import {
  sampleAutomaticQuestions,
  questionsForAttempt,
  sampleWeeklyQuestions,
} from "./attempt-selection";
import { gradeWeightedAttempt } from "@/lib/scoring/weighted-attempt";

describe("automatic weekly attempt selection", () => {
  const pool = Array.from({ length: 100 }, (_, index) => ({ id: index + 1 }));
  it("samples at most fifty unique questions", () => {
    const sample = sampleAutomaticQuestions([...pool, pool[0]], 80, "user-1:attempt-1");
    expect(sample).toHaveLength(50);
    expect(new Set(sample.map((q) => q.id)).size).toBe(50);
  });
  it("has stable seeded selection and independently sampled student sets", () => {
    const first = sampleAutomaticQuestions(pool, 50, "user-1:attempt-1");
    expect(sampleAutomaticQuestions(pool, 50, "user-1:attempt-1")).toEqual(first);
    expect(
      sampleAutomaticQuestions(pool, 50, "user-2:attempt-2")
        .map((q) => q.id)
        .sort(),
    ).not.toEqual(first.map((q) => q.id).sort());
  });
  it("uses the available pool when fewer than fifty are present", () => {
    expect(sampleAutomaticQuestions(pool.slice(0, 12), 50, "seed")).toHaveLength(12);
  });
  it("restores the persisted selection and order regardless of pool sorting", () => {
    expect(
      questionsForAttempt([...pool].reverse(), [51, 2, 10]).map((q) => q.id),
    ).toEqual([51, 2, 10]);
    expect(questionsForAttempt(pool, null)).toBe(pool);
  });
  it("does not widen empty, duplicated or missing snapshots to the full pool", () => {
    expect(() => questionsForAttempt(pool, [])).toThrow(/unavailable/);
    expect(() => questionsForAttempt(pool, [1, 1])).toThrow(/unavailable/);
    expect(() => questionsForAttempt(pool, [999])).toThrow(/unavailable/);
  });
  it("grades only selected questions rather than dividing by the full pool", () => {
    const questions = pool.map((q) => ({
      ...q,
      questionType: "options" as const,
      marks: 1,
      options: [{ id: q.id * 10, isCorrect: true }],
      blanks: [],
    }));
    const selected = questionsForAttempt(questions, [2, 5]);
    const score = gradeWeightedAttempt(
      selected,
      selected.map((q) => ({
        questionId: q.id,
        selectedOptionId: q.id * 10,
        blankAnswers: {},
      })),
    );
    expect(score.score).toBe(100);
    expect(score.totalMarks).toBe(2);
  });
});

describe("weekly source priority", () => {
  it("includes current-week questions before sampling historical supplements", () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ id: i + 1 }));
    const selected = sampleWeeklyQuestions(rows, 50, "seed", 20);
    expect(selected).toHaveLength(50);
    for (let id = 1; id <= 20; id++) expect(selected.some((q) => q.id === id)).toBe(true);
  });
  it("samples only current-week questions when there are at least fifty", () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ id: i + 1 }));
    expect(sampleWeeklyQuestions(rows, 50, "seed", 90).every((q) => q.id <= 90)).toBe(
      true,
    );
  });
});
