"use client";
import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  builderBlocks,
  type BuilderPassage,
  type BuilderQuestion,
} from "@/lib/quizzes/builder";
import type { QuizDraftPayloadInput } from "@/lib/validation/quiz-questions";
import type { SubmittedAnswerInput } from "@/lib/validation/attempts";
import { QuizIntroduction, QuizQuestionView } from "./quiz-student-view";
import { QuizCalculator } from "./quiz-calculator";
import { hasQuizAnswer, QuizQuestionProgress } from "./quiz-question-progress";
function PreviewContent({
  payload,
  coverUrl,
}: {
  payload: QuizDraftPayloadInput;
  coverUrl: string | null;
}) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [answers, setAnswers] = useState<Record<number, SubmittedAnswerInput>>({});
  const rows = builderBlocks(
    payload.questions.map((q, i): BuilderQuestion => ({
      ...q,
      clientKey: q.clientKey ?? `preview-${i}`,
    })),
    payload.passages as BuilderPassage[],
  ).flatMap((b) => b.questions);
  if (finished)
    return (
      <div className="space-y-5 rounded-2xl border border-line bg-panel p-6 text-center sm:p-10">
        <CheckCircle2 className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-ink">Preview complete</h2>
        <p role="status" className="mx-auto max-w-md text-base text-sub">
          No attempt was submitted. Student results remain pending until grading and Admin
          release.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setFinished(false);
            setStarted(false);
            setIndex(0);
            setAnswers({});
          }}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Restart preview
        </Button>
      </div>
    );
  if (rows.length === 0)
    return (
      <div
        role="status"
        className="rounded-xl border border-line bg-panel p-6 text-center"
      >
        <p className="text-lg font-semibold text-ink">No questions yet</p>
        <p className="mt-2 text-base text-sub">
          This quiz is still empty. Add questions in the builder to preview the
          assessment.
        </p>
      </div>
    );
  if (!started)
    return (
      <QuizIntroduction
        preview
        quiz={{
          title: payload.details.title || "Untitled quiz",
          description: payload.details.description ?? "",
          instructions: payload.details.instructions ?? "",
          durationSeconds: payload.details.durationSeconds,
          passMark: payload.details.passMark,
          questionCount: rows.length,
          totalMarks: rows.reduce((sum, q) => sum + q.marks, 0),
          coverImageUrl: coverUrl,
          allowMultipleAttempts: payload.settings.allowMultipleAttempts,
          maxAttempts: payload.settings.maxAttempts,
          allowResume: payload.settings.allowResume,
          deductMarksForWrong: payload.settings.deductMarksForWrong,
          hasOpenAttempt: false,
          canStart: true,
          windowOpen: true,
        }}
        onStart={() => setStarted(true)}
      />
    );
  const q = rows[index];
  if (!q)
    return (
      <p role="status" className="text-base text-sub">
        Add questions to preview this quiz.
      </p>
    );
  const passage = payload.passages.find((p) => p.clientKey === q.passageKey);
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <p className="break-words text-lg font-semibold tracking-tight text-ink">
          {payload.details.title || "Untitled quiz"}
        </p>
        <QuizQuestionProgress
          current={index}
          answered={rows.map((row, i) =>
            hasQuizAnswer(
              {
                questionType: row.questionType,
                blankIndexes: (row.blanks ?? []).map((_, j) => j + 1),
              },
              answers[i],
            ),
          )}
          onSelect={setIndex}
        />
        {payload.settings.showCalculator && <QuizCalculator />}
      </div>
      <QuizQuestionView
        number={index + 1}
        question={{
          id: index + 1,
          questionType: q.questionType,
          numericUnit: q.numericUnit,
          bodyRichText: q.bodyRichText,
          marks: q.marks,
          options: (q.options ?? []).map((o, i) => ({
            id: i + 1,
            optionText: o.optionText,
          })),
          blankIndexes: (q.blanks ?? []).map((_, i) => i + 1),
          passage: passage
            ? { id: 1, title: passage.title, bodyRichText: passage.bodyRichText }
            : null,
        }}
        answer={answers[index] ?? { questionId: index + 1 }}
        onChange={(answer) => {
          setAnswers((old) => ({ ...old, [index]: answer }));
          if (
            payload.settings.autoNextQuestion &&
            q.questionType === "options" &&
            answer.selectedOptionId &&
            index < rows.length - 1
          )
            setIndex(index + 1);
        }}
      />
      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 rounded-xl border border-line bg-panel/95 p-3 backdrop-blur-sm">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          className="min-h-11"
          onClick={() =>
            index < rows.length - 1 ? setIndex(index + 1) : setFinished(true)
          }
        >
          {index < rows.length - 1 ? "Next question" : "Finish preview"}
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
export function QuizPreview({
  open,
  onOpenChange,
  payload,
  coverUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payload: QuizDraftPayloadInput;
  coverUrl: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-2xl border-line bg-canvas p-4 text-ink sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle>Student preview</DialogTitle>
          <DialogDescription className="text-sub">
            Try the student experience. Your answers here are not saved.
          </DialogDescription>
        </DialogHeader>
        <PreviewContent payload={payload} coverUrl={coverUrl} />
      </DialogContent>
    </Dialog>
  );
}
