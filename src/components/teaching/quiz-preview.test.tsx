import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QuizPreview } from "./quiz-preview";
import { quizDraftPayloadSchema } from "@/lib/validation/quiz-questions";
import { initialQuizSettings } from "@/lib/validation/quiz-settings";

it("explains an empty quiz without offering a start action", () => {
  const payload = quizDraftPayloadSchema.parse({
    details: { title: "Draft quiz", passMark: 60 },
    settings: initialQuizSettings,
    questions: [],
    passages: [],
  });
  render(<QuizPreview open onOpenChange={() => {}} payload={payload} coverUrl={null} />);
  expect(screen.getByText("No questions yet")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /start/i })).not.toBeInTheDocument();
});

it("preserves preview answers across navigation and offers a clean restart", async () => {
  const { fireEvent } = await import("@testing-library/react");
  const payload = quizDraftPayloadSchema.parse({
    details: { title: "Math practice", passMark: 60 },
    settings: initialQuizSettings,
    questions: [
      {
        clientKey: "one",
        questionType: "options",
        bodyRichText:
          '<p>Solve <span data-type="inline-math" data-latex="x^2"></span></p>',
        marks: 1,
        options: [
          { optionText: "<p>Four</p>", isCorrect: true },
          { optionText: "<p>Two</p>", isCorrect: false },
        ],
      },
      {
        clientKey: "two",
        questionType: "essay",
        bodyRichText: "<p>Explain your reasoning.</p>",
        marks: 1,
      },
    ],
    passages: [],
  });
  const { container } = render(
    <QuizPreview open onOpenChange={() => {}} payload={payload} coverUrl={null} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Start preview" }));
  expect(document.querySelector(".katex")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "A. Four" }));
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  fireEvent.change(screen.getByLabelText("Your response"), {
    target: { value: "My reasoning" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(screen.getByRole("radio", { name: "A. Four" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "Next question" }));
  expect(screen.getByLabelText("Your response")).toHaveValue("My reasoning");
  fireEvent.click(screen.getByRole("button", { name: "Finish preview" }));
  expect(screen.getByText("Preview complete")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Restart preview" }));
  fireEvent.click(screen.getByRole("button", { name: "Start preview" }));
  expect(screen.getByRole("radio", { name: "A. Four" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(container.querySelector("[data-correct]")).toBeNull();
});
