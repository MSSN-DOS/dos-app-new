"use client";
import { useMemo, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import { parseQuizBulk } from "@/lib/validation/quiz-bulk";
import {
  bulkExamples,
  bulkTypeLabels,
  bulkMathExamples,
  bulkAiInstructions,
  type BulkQuestionType,
} from "@/lib/quizzes/bulk-guide";
import type { BuilderQuestion } from "@/lib/quizzes/builder";
import { QuizRichText } from "./quiz-student-view";

const pageSize = 5;
export function QuizBulkDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (questions: BuilderQuestion[]) => void;
}) {
  const [type, setType] = useState<BulkQuestionType>("fill_in_gap");
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const result = useMemo(() => parseQuizBulk({ type, text }), [type, text]);
  const pages = Math.ceil(result.questions.length / pageSize);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const changeText = (value: string) => {
    setText(value);
    setPage(0);
  };
  const copyInstructions = async () => {
    const instructions = bulkAiInstructions(type);
    try {
      await navigator.clipboard.writeText(instructions);
      setCopyStatus("AI instructions copied");
      setCopyFallback("");
    } catch {
      setCopyFallback(instructions);
      setCopyStatus("Copy the instructions from the field below");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="bottom-0 left-0 right-0 top-auto flex max-h-[95dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-hidden rounded-b-none rounded-t-2xl border-line bg-panel p-0 text-ink sm:bottom-auto sm:left-1/2 sm:right-auto sm:top-1/2 sm:max-w-5xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
      >
        <DialogHeader className="shrink-0 border-b border-line p-4 pr-16 text-left sm:px-6">
          <DialogTitle>Bulk paste questions</DialogTitle>
          <DialogDescription className="text-base text-sub">
            Paste, preview, then add. Up to 100 questions per batch.
          </DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button
            variant="ghost"
            className="absolute right-2 top-2 size-11"
            aria-label="Close bulk paste"
          >
            <X className="size-5" />
          </Button>
        </DialogClose>
        <div className="grid min-h-0 gap-6 overflow-y-auto p-4 sm:p-6 md:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <Label htmlFor="bulk-type" className="text-base">
              Question type
            </Label>
            <Select
              value={type}
              onValueChange={(value) => {
                if (value in bulkExamples) {
                  setType(value as BulkQuestionType);
                  setPage(0);
                  setCopyStatus("");
                  setCopyFallback("");
                }
              }}
            >
              <SelectTrigger id="bulk-type" className="min-h-11 w-full text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="[&_[role=option]]:min-h-11 [&_[role=option]]:text-base">
                {(Object.keys(bulkExamples) as BulkQuestionType[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {bulkTypeLabels[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="bulk-text" className="text-base">
                Questions
              </Label>
              <Button
                variant="ghost"
                className="min-h-11 text-base"
                disabled={!!text.trim()}
                onClick={() => changeText(bulkExamples[type])}
              >
                Use example
              </Button>
            </div>
            <Textarea
              ref={input}
              id="bulk-text"
              rows={9}
              maxLength={100000}
              value={text}
              aria-describedby="bulk-hint"
              className="min-h-56 w-full min-w-0 font-mono text-base"
              placeholder={bulkExamples[type]}
              onChange={(e) => changeText(e.target.value)}
            />
            <p id="bulk-hint" className="text-base text-sub">
              Separate blocks with a blank line. Wrap maths in $…$. Tab rows still work.
            </p>
            {text.trim() && result.errors.length > 0 && (
              <ul
                role="alert"
                className="max-h-36 list-disc overflow-y-auto break-words pl-5 text-base text-ruby"
              >
                {result.errors.map((error, i) => (
                  <li key={i}>{error}</li>
                ))}
              </ul>
            )}
            <Collapsible className="border-t border-line pt-2">
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  className="group min-h-11 w-full justify-between px-0 text-base"
                >
                  Formatting guide
                  <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 text-base">
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <strong>Options:</strong> A., B., C.… then <code>Answer: B</code>. One
                    correct answer.
                  </li>
                  <li>
                    <strong>Gaps:</strong> use <code>[gap]</code>, then{" "}
                    <code>Answer: Abuja</code>. For different gaps, separate answers with
                    |. Answers are plain text, matched exactly after trimming and ignoring
                    case.
                  </li>
                  <li>
                    <strong>True / False:</strong> finish with <code>Answer: True</code>{" "}
                    or <code>Answer: False</code>.
                  </li>
                  <li>
                    <strong>Maths:</strong> use <code>$frac(a, b)$</code>. Functions nest;
                    use x, not dx, as an integral variable. Formats notation; does not
                    solve it.
                  </li>
                  <li>
                    <strong>Tab rows:</strong> one question per line; Tab or literal{" "}
                    <code>\t</code> separates columns. Prefix the correct option with *.
                    One answer column per gap; True/False uses one answer column.
                  </li>
                </ul>
                <div className="grid min-w-0 gap-2 rounded-xl bg-muted p-3">
                  {bulkMathExamples.map((example) => (
                    <code key={example} className="break-words [overflow-wrap:anywhere]">
                      {example}
                    </code>
                  ))}
                </div>
                <p className="text-sub">
                  Chemistry uses quoted formula text; reactions are not automatically
                  balanced. Use pow for compound exponents. Escape a currency sign as{" "}
                  <code>\$</code>. In normal question and option editors, paste the same
                  $…$ syntax to create editable equations. Typed expressions also format
                  when you leave the field.
                </p>
                <pre className="whitespace-pre-wrap break-words rounded-xl bg-muted p-3 font-mono text-base [overflow-wrap:anywhere]">
                  {bulkExamples[type].split("\n\n")[0]}
                </pre>
                <Button
                  variant="outline"
                  className="min-h-11 text-base"
                  onClick={() => void copyInstructions()}
                >
                  <Copy className="size-4" />
                  Copy AI instructions
                </Button>
                <p role="status" className="text-base text-sub">
                  {copyStatus}
                </p>
                {copyFallback && (
                  <>
                    <Label htmlFor="bulk-copy-fallback">AI instructions</Label>
                    <Textarea
                      id="bulk-copy-fallback"
                      readOnly
                      value={copyFallback}
                      className="min-h-40 text-base"
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </>
                )}
              </CollapsibleContent>
            </Collapsible>
          </div>
          <section aria-label="Bulk question preview" className="min-w-0 space-y-4">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-semibold">Preview</h3>
              <p role="status" className="text-base text-sub">
                {result.questions.length}{" "}
                {result.questions.length === 1 ? "question" : "questions"} ready to add
              </p>
            </div>
            {!result.questions.length ? (
              <p className="rounded-xl border border-dashed border-line p-6 text-base text-sub">
                {text.trim()
                  ? "Fix the highlighted errors to preview and add this batch."
                  : "Paste questions or use an example to see the preview."}
              </p>
            ) : (
              <>
                {result.questions
                  .slice(currentPage * pageSize, (currentPage + 1) * pageSize)
                  .map((question, i) => (
                    <article
                      key={question.clientKey}
                      className="min-w-0 space-y-3 rounded-xl border border-line p-4"
                    >
                      <p className="text-base text-sub">
                        Question {currentPage * pageSize + i + 1}
                      </p>
                      <QuizRichText value={question.bodyRichText} />
                      {question.options?.map((option, index) => (
                        <div
                          key={index}
                          className="flex min-w-0 items-start gap-2 rounded-lg border border-line p-3"
                        >
                          <span className="shrink-0 text-sub">
                            {String.fromCharCode(65 + index)}.
                          </span>
                          <QuizRichText className="flex-1" value={option.optionText} />
                          {option.isCorrect && (
                            <span className="shrink-0 text-base text-success">
                              <Check className="size-5" aria-hidden="true" />
                              <span className="sr-only">Correct answer</span>
                            </span>
                          )}
                        </div>
                      ))}
                      {question.blanks?.map((blank, index) => (
                        <p key={index} className="break-words text-base text-sub">
                          Gap {index + 1}: {blank.acceptedAnswer}
                        </p>
                      ))}
                    </article>
                  ))}
                {pages > 1 && (
                  <nav
                    aria-label="Bulk preview pages"
                    className="flex items-center justify-between gap-2"
                  >
                    <Button
                      variant="outline"
                      aria-label="Previous preview page"
                      className="size-11"
                      disabled={!currentPage}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      <ChevronLeft />
                    </Button>
                    <span>
                      Page {currentPage + 1} of {pages}
                    </span>
                    <Button
                      variant="outline"
                      aria-label="Next preview page"
                      className="size-11"
                      disabled={currentPage + 1 >= pages}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      <ChevronRight />
                    </Button>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
          <Button
            variant="outline"
            className="min-h-11 text-base"
            onClick={() => {
              const field = input.current;
              if (field) {
                const start = field.selectionStart;
                changeText(text.slice(0, start) + "\t" + text.slice(field.selectionEnd));
                field.focus();
                requestAnimationFrame(() =>
                  field.setSelectionRange(start + 1, start + 1),
                );
              }
            }}
          >
            Insert separator
          </Button>
          <Button
            className="min-h-11 text-base"
            disabled={!result.questions.length}
            onClick={() => {
              onAdd(
                result.questions.map((question) => ({
                  ...question,
                  clientKey: crypto.randomUUID(),
                })),
              );
              changeText("");
              onOpenChange(false);
            }}
          >
            Add {result.questions.length}{" "}
            {result.questions.length === 1 ? "question" : "questions"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
