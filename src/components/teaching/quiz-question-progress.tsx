"use client";

import { useState } from "react";
import { Check, ChevronDown, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type { StudentQuizQuestion } from "@/lib/quizzes/student";
import type { SubmittedAnswerInput } from "@/lib/validation/attempts";

export function hasQuizAnswer(
  question: Pick<StudentQuizQuestion, "questionType" | "blankIndexes">,
  answer?: SubmittedAnswerInput,
): boolean {
  if (question.questionType === "options") return answer?.selectedOptionId != null;
  if (question.questionType === "multi_answer")
    return Boolean(answer?.selectedOptionIds?.length);
  if (question.questionType === "numeric") return Boolean(answer?.numericAnswer?.trim());
  if (question.questionType === "essay") return Boolean(answer?.essayAnswer?.trim());
  return (
    question.blankIndexes.length > 0 &&
    question.blankIndexes.every((blank) =>
      Boolean(answer?.blankAnswers?.[String(blank)]?.trim()),
    )
  );
}

export function QuizQuestionProgress({
  current,
  answered,
  onSelect,
  disabled = false,
}: {
  current: number;
  answered: boolean[];
  onSelect: (index: number) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(answered.length <= 8);
  const completed = answered.filter(Boolean).length;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base text-sub">
          Question <span className="font-semibold text-ink">{current + 1}</span> of{" "}
          {answered.length}
        </p>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 gap-2 text-base"
            aria-label="Show question navigator"
          >
            <ListOrdered className="size-4" aria-hidden="true" />
            {completed}/{answered.length} answered
            <ChevronDown
              className={cn("size-4 transition-transform", open && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
        </CollapsibleTrigger>
      </div>
      <div
        role="progressbar"
        aria-label="Quiz completion"
        aria-valuemin={0}
        aria-valuemax={answered.length}
        aria-valuenow={completed}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{
            width: `${answered.length ? (completed / answered.length) * 100 : 0}%`,
          }}
        />
      </div>
      <CollapsibleContent>
        <nav
          aria-label="Questions"
          className="grid max-h-56 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 overflow-y-auto p-0.5"
        >
          {answered.map((done, index) => (
            <Button
              key={index}
              type="button"
              variant={current === index ? "default" : "outline"}
              disabled={disabled}
              aria-current={current === index ? "step" : undefined}
              aria-label={`Go to question ${index + 1}`}
              title={`Question ${index + 1}: ${done ? "answered" : "unanswered"}`}
              className={cn(
                "relative min-h-11 min-w-11 p-0",
                done &&
                  current !== index &&
                  "border-primary/40 bg-primary/10 text-primary",
              )}
              onClick={() => {
                onSelect(index);
                if (answered.length > 8) setOpen(false);
              }}
            >
              {index + 1}
              {done && (
                <Check
                  className="absolute right-0.5 bottom-0.5 size-2.5"
                  aria-hidden="true"
                />
              )}
              <span className="sr-only">{done ? "Answered" : "Unanswered"}</span>
            </Button>
          ))}
        </nav>
      </CollapsibleContent>
    </Collapsible>
  );
}
