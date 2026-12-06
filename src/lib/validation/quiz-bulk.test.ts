import { describe, expect, it } from "vitest";
import { parseQuizBulk } from "./quiz-bulk";
describe("validated bulk paste", () => {
  it("creates multiple-answer and numeric questions with grading data", () => {
    expect(
      parseQuizBulk({
        type: "multi_answer",
        text: "Select primes\t*2\t4\t*3",
      }).questions[0].options?.filter((option) => option.isCorrect),
    ).toHaveLength(2);
    expect(
      parseQuizBulk({ type: "numeric", text: "Force?\t6.2\t0.1\tN" }).questions[0],
    ).toMatchObject({ numericAnswer: 6.2, numericTolerance: 0.1, numericUnit: "N" });
  });
  it("preserves exact gap answers, escapes markup and validates every row", () => {
    expect(
      parseQuizBulk({ type: "fill_in_gap", text: "<energy> [gap]\twatt|W" }).questions[0],
    ).toMatchObject({
      bodyRichText: "<p>&lt;energy&gt; [gap]</p>",
      blanks: [{ acceptedAnswer: "watt|W" }],
    });
    const result = parseQuizBulk({
      type: "options",
      text: "Valid\t*A\tB\nInvalid\tA\tB",
    });
    expect(result.questions).toEqual([]);
    expect(result.errors.join(" ")).toMatch(/Line 2/);
  });
  it("rejects missing gaps, missing numeric answers and excessive row counts", () => {
    for (const input of [
      { type: "fill_in_gap" as const, text: "[gap] [gap]\tone" },
      { type: "numeric" as const, text: "Value?" },
      {
        type: "essay" as const,
        text: Array.from({ length: 101 }, () => "Explain").join("\n"),
      },
    ])
      expect(parseQuizBulk(input).errors.length).toBeGreaterThan(0);
  });
});

describe("structured bulk questions", () => {
  it("parses option blocks and nested formulas into editable atoms", () => {
    const result = parseQuizBulk({
      type: "options",
      text: '1. Evaluate $int(0,1,frac(sqrt(x),2),x)$.\nA. $frac(1,3)$\nB. $unit(1,"m/s^2")$\nAnswer: A',
    });
    expect(result.errors).toEqual([]);
    expect(result.questions[0].bodyRichText).toContain(
      'data-latex="\\int_{0}^{1} \\frac{\\sqrt{x}}{2}\\,dx"',
    );
    expect(result.questions[0].options?.map((option) => option.isCorrect)).toEqual([
      true,
      false,
    ]);
    expect(result.questions[0].options?.[1].optionText).toContain("\\mathrm{m/s^2}");
  });
  it("keeps one exact answer per gap, including literal pipes in tab rows", () => {
    const result = parseQuizBulk({
      type: "fill_in_gap",
      text: "1. [gap] and [gap].\nAnswer: N | J",
    });
    expect(result.errors).toEqual([]);
    expect(result.questions[0].blanks).toEqual([
      { acceptedAnswer: "N" },
      { acceptedAnswer: "J" },
    ]);
    expect(
      parseQuizBulk({ type: "fill_in_gap", text: "[gap]\twatt|W" }).questions[0]
        .blanks?.[0].acceptedAnswer,
    ).toBe("watt|W");
  });
  it("accepts CRLF blocks, true/false and existing literal tab notation", () => {
    expect(
      parseQuizBulk({
        type: "true_false",
        text: "1. $pow(2,3)$ equals 8.\r\nAnswer: True\r\n\r\n2. False statement.\r\nAnswer: False",
      }).questions,
    ).toHaveLength(2);
    const result = parseQuizBulk({ type: "options", text: "Value?\\t*$frac(1,2)$\\t2" });
    expect(result.errors).toEqual([]);
    expect(result.questions[0].options?.[0].optionText).toContain(
      'data-type="inline-math"',
    );
  });
  it.each([
    "1. Test\nA. One\nB. Two\nAnswer: A,C",
    "1. Test\nA. One\nA. Two\nAnswer: A",
    "1. Test\nA. One\nC. Two\nAnswer: A",
    "1. Test\nA. One\nB. Two\nAnswer: B\nAnswer: A",
    "1. $frac(x)$\nA. One\nB. Two\nAnswer: A",
    "1. Test\nA. One\nB. Two\nAnswer: A\n2. Missing blank separator\nA. One\nB. Two\nAnswer: B",
  ])("atomically rejects malformed block %s", (text) => {
    const result = parseQuizBulk({ type: "options", text });
    expect(result.questions).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
  });
  it("rejects malformed gap counts and symbolic gap answers", () => {
    for (const text of ["[gap] [gap]\nAnswer: one", "[gap]\nAnswer: $frac(1,2)$"])
      expect(parseQuizBulk({ type: "fill_in_gap", text }).errors.length).toBeGreaterThan(
        0,
      );
  });
  it("counts blocks, not option lines, for the 100-question limit", () => {
    const block = "1. Test\nA. One\nB. Two\nAnswer: A";
    expect(
      parseQuizBulk({ type: "options", text: Array(100).fill(block).join("\n\n") })
        .questions,
    ).toHaveLength(100);
    expect(
      parseQuizBulk({ type: "options", text: Array(101).fill(block).join("\n\n") })
        .errors,
    ).toContain("Paste at most 100 questions at once");
  });
});

it("supports chemistry in block and tab question/option text", () => {
  const block = parseQuizBulk({
    type: "options",
    text: '1. Identify $chem("SO4^2-")$.\nA. Sulfate\nB. Water $chem("H2O")$\nAnswer: A',
  });
  expect(block.errors).toEqual([]);
  expect(block.questions[0].bodyRichText).toContain("\\ce{SO4^2-}");
  expect(block.questions[0].options?.[1].optionText).toContain("\\ce{H2O}");
  const tab = parseQuizBulk({
    type: "true_false",
    text: '$reaction("2 H2 + O2", "2 H2O")$ is balanced.\tTrue',
  });
  expect(tab.errors).toEqual([]);
  expect(tab.questions[0].bodyRichText).toContain("\\ce{2 H2 + O2 -&gt; 2 H2O}");
});
