import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { hasQuizAnswer, QuizQuestionProgress } from "./quiz-question-progress";

describe("quiz answer progress", () => {
  it("counts a gap question only when all blanks have answers", () => {
    const question = { questionType: "fill_in_gap" as const, blankIndexes: [1, 2] };
    expect(
      hasQuizAnswer(question, { questionId: 1, blankAnswers: { 1: "x", 2: " " } }),
    ).toBe(false);
    expect(
      hasQuizAnswer(question, { questionId: 1, blankAnswers: { 1: "x", 2: "y" } }),
    ).toBe(true);
    expect(hasQuizAnswer({ ...question, blankIndexes: [] })).toBe(false);
  });
  it("accepts zero as a filled numeric response", () => {
    expect(
      hasQuizAnswer(
        { questionType: "numeric", blankIndexes: [] },
        { questionId: 1, numericAnswer: "0" },
      ),
    ).toBe(true);
  });
  it("keeps large quizzes compact until the navigator is requested", () => {
    const onSelect = vi.fn();
    render(
      <QuizQuestionProgress
        current={0}
        answered={Array.from({ length: 50 }, (_, i) => i < 2)}
        onSelect={onSelect}
      />,
    );
    expect(
      screen.queryByRole("navigation", { name: "Questions" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Quiz completion" })).toHaveAttribute(
      "aria-valuenow",
      "2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Show question navigator" }));
    expect(screen.getAllByRole("button", { name: /Go to question/ })).toHaveLength(50);
    fireEvent.click(screen.getByRole("button", { name: "Go to question 50" }));
    expect(onSelect).toHaveBeenCalledWith(49);
    expect(
      screen.queryByRole("navigation", { name: "Questions" }),
    ).not.toBeInTheDocument();
  });
  it("prevents jumping while the attempt is submitting", () => {
    const onSelect = vi.fn();
    render(
      <QuizQuestionProgress
        current={0}
        answered={[true, false]}
        onSelect={onSelect}
        disabled
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go to question 2" }));
    expect(onSelect).not.toHaveBeenCalled();
  });
});
