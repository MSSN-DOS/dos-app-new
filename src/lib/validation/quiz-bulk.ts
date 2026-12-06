import { z } from "zod";
import {
  newBuilderQuestion,
  type BuilderQuestion,
  type QuestionPreset,
} from "@/lib/quizzes/builder";
import { functionTextToHtml } from "@/lib/quizzes/function-math";
import { quizQuestionPublishSchema } from "./quiz-questions";
export const quizBulkSchema = z.object({
  type: z.enum([
    "options",
    "multi_answer",
    "fill_in_gap",
    "numeric",
    "true_false",
    "essay",
  ]),
  text: z.string().trim().min(1, "Paste at least one question").max(100000),
});
function escapedParagraph(value: string): string {
  return `<p>${functionTextToHtml(value)}</p>`;
}

function blockColumns(block: string, type: QuestionPreset): string[] {
  const lines = block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const answerLines = lines.filter((line) => /^Answer\s*:/i.test(line));
  if (answerLines.length !== 1 || !/^Answer\s*:/i.test(lines.at(-1) ?? ""))
    throw new Error("End each question with exactly one Answer: line");
  const answer = lines
    .pop()!
    .replace(/^Answer\s*:\s*/i, "")
    .trim();
  if (!answer) throw new Error("Provide an answer");
  const body: string[] = [];
  const options: { letter: string; text: string }[] = [];
  for (const line of lines) {
    const match = line.match(/^([A-Z])[.)]\s+(.+)$/);
    if (match) options.push({ letter: match[1], text: match[2] });
    else if (options.length) throw new Error("Put each option on one line");
    else body.push(line);
  }
  const question = body.join(" ").replace(/^\d+[.)]\s*/, "");
  if (!question) throw new Error("Write the question text");
  if (type === "options") {
    if (options.length < 2) throw new Error("Provide at least two labelled options");
    if (options.some((option, i) => option.letter !== String.fromCharCode(65 + i)))
      throw new Error("Label options in order: A., B., C., …");
    const correct = answer.toUpperCase();
    if (!options.some((option) => option.letter === correct))
      throw new Error("Answer must be one option letter, e.g. Answer: B");
    return [
      question,
      ...options.map((option) => `${option.letter === correct ? "*" : ""}${option.text}`),
    ];
  }
  if (options.length)
    throw new Error("Labelled options are only supported for Options questions");
  if (type === "fill_in_gap") {
    if (!question.includes("[gap]")) throw new Error("Use [gap] for each blank");
    return [question, ...answer.split("|").map((value) => value.trim())];
  }
  if (type === "true_false") return [question, answer];
  throw new Error("Use Tab rows for this legacy question type");
}
export function parseQuizBulk(input: z.input<typeof quizBulkSchema>): {
  questions: BuilderQuestion[];
  errors: string[];
} {
  const parsed = quizBulkSchema.safeParse(input);
  if (!parsed.success)
    return { questions: [], errors: parsed.error.issues.map((issue) => issue.message) };
  // Do not infer blocks from numbering alone: legacy questions may be numbered.
  const blocks = /(^|\n)\s*Answer\s*:/i.test(parsed.data.text);
  const rows = (
    blocks ? parsed.data.text.split(/\r?\n[ \t]*\r?\n/) : parsed.data.text.split(/\r?\n/)
  )
    .map((text, index) => ({ text, index }))
    .filter((line) => line.text.trim());
  if (rows.length > 100)
    return { questions: [], errors: ["Paste at most 100 questions at once"] };
  const questions: BuilderQuestion[] = [];
  const errors: string[] = [];
  for (const { text, index } of rows) {
    try {
      const [body, ...answers] = blocks
        ? blockColumns(text, parsed.data.type)
        : text
            .replaceAll("\\t", "\t")
            .split("\t")
            .map((part) => part.trim());
      const type: QuestionPreset = parsed.data.type;
      const q = newBuilderQuestion(type, `bulk-${index}`);
      q.bodyRichText = escapedParagraph(body);
      if (type === "fill_in_gap") {
        if (!body.includes("[gap]")) q.bodyRichText = escapedParagraph(`${body} [gap]`);
        if (answers.some((answer) => answer.includes("$")))
          throw new Error(
            "Gap answers are plain text for exact matching; use maths in the question instead",
          );
        q.blanks = answers.map((acceptedAnswer) => ({ acceptedAnswer }));
        if ((q.bodyRichText.match(/\[gap\]/g) ?? []).length !== answers.length)
          errors.push(`Line ${index + 1}: provide one answer column per [gap]`);
      } else if (type === "options" || type === "multi_answer")
        q.options = answers.map((answer) => ({
          isCorrect: answer.startsWith("*"),
          optionText: escapedParagraph(answer.replace(/^\*/, "")),
        }));
      else if (type === "numeric") {
        q.numericAnswer = answers[0] ? Number(answers[0]) : null;
        q.numericTolerance = answers[1] ? Number(answers[1]) : 0;
        q.numericUnit = answers[2] ?? "";
        if (answers.length > 3)
          errors.push(`Line ${index + 1}: use answer, tolerance and unit columns only`);
      } else if (type === "true_false") {
        const answer = answers[0]?.toLowerCase();
        q.options = q.options?.map((o, i) => ({
          ...o,
          isCorrect: answer === (i === 0 ? "true" : "false"),
        }));
        if (answers.length !== 1)
          errors.push(`Line ${index + 1}: supply one True or False answer`);
      }
      const valid = quizQuestionPublishSchema.safeParse(q);
      if (!valid.success)
        errors.push(
          ...valid.error.issues.map((issue) => `Line ${index + 1}: ${issue.message}`),
        );
      else questions.push({ ...valid.data, clientKey: q.clientKey });
    } catch (error) {
      errors.push(
        `Line ${index + 1}${blocks ? " (question block)" : ""}: ${error instanceof Error ? error.message : "Check the question format"}`,
      );
    }
  }
  return { questions: errors.length ? [] : questions, errors };
}
