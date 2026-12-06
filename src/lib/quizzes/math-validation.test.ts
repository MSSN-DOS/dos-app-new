import { describe, expect, it } from "vitest";
import { scienceTemplateEditorHtml } from "./science-templates";
import { richTextMathIssue } from "./math-validation";
import {
  collectQuizPublishBlockers,
  quizDraftPayloadSchema,
} from "@/lib/validation/quiz-questions";

const math = (source: string) =>
  `<span data-type="inline-math" data-latex="${source}"></span>`;
describe("formula publication safety", () => {
  it.each(["\\frac{a}{b}", "\\ce{2H2 + O2 -> 2H2O}", "x^{2}"])(
    "accepts supported maths and chemistry: %s",
    (source) => {
      expect(richTextMathIssue(math(source))).toBeNull();
    },
  );
  it.each(["\\placeholder{}", "\\frac{1}{\\placeholder{}}", ""])(
    "blocks unfinished MathLive slots: %s",
    (source) => {
      expect(richTextMathIssue(math(source))).toContain("placeholder");
    },
  );
  it("rejects invalid syntax without executing markup", () => {
    expect(richTextMathIssue(math("\\frac{"))).toContain("syntax");
  });
  it("blocks unfilled legacy science slots", () => {
    expect(
      richTextMathIssue(
        '<span data-type="inline-math" data-latex="x" data-science-template="fraction" data-science-values="[&quot;1&quot;,&quot;&quot;]"></span>',
      ),
    ).toContain("placeholder");
  });
  it("keeps unfinished formulas in drafts and identifies every publish field", () => {
    const incomplete = math("\\placeholder{}");
    const payload = {
      details: { title: "Quiz", description: incomplete, instructions: incomplete },
      questions: [
        {
          questionType: "options",
          bodyRichText: incomplete,
          reasonRichText: incomplete,
          options: [
            { optionText: incomplete, isCorrect: true },
            { optionText: "Other", isCorrect: false },
          ],
          marks: 1,
        },
      ],
    };
    expect(quizDraftPayloadSchema.safeParse(payload).success).toBe(true);
    expect(collectQuizPublishBlockers(payload).map((blocker) => blocker.path)).toEqual(
      expect.arrayContaining([
        "details.description",
        "details.instructions",
        "questions.0.bodyRichText",
        "questions.0.reasonRichText",
        "questions.0.options.0.optionText",
      ]),
    );
  });
});

it("upgrades legacy slots to editable LaTeX and retains empty placeholders", () => {
  const legacy =
    '<span data-type="inline-math" data-latex="ignored" data-science-template="fraction" data-science-values="[&quot;a&amp;b&quot;,&quot;&quot;]"></span>';
  const current = scienceTemplateEditorHtml(legacy);
  expect(current).toContain('data-latex="\\frac{a&amp;b}{\\placeholder{}}"');
  expect(current).not.toContain("data-science");
  expect(richTextMathIssue(current)).toContain("placeholder");
});
