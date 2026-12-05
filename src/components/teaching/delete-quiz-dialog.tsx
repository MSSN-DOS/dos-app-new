"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch } from "@/lib/auth/client-fetch";
import { quizRemovalSchema } from "@/lib/validation/quiz-removal";

export type DeleteQuizTarget = {
  id: number;
  title: string;
  status: "draft" | "published";
  hasAttempts?: boolean;
  removedAt?: string | null;
};
type Impact = {
  title: string;
  revision: number;
  removedAt: string | null;
  students: number;
  attempts: number;
  released: number;
  isTest: boolean;
  audit: { action: string; reason: string; at: string }[];
};

export function DeleteQuizDialog({
  quiz,
  onOpenChange,
  onCompleted,
}: {
  quiz: DeleteQuizTarget | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: (archived: boolean) => void;
}) {
  // Remount keyed form on each target/close so old confirmation cannot carry over.
  return (
    <Dialog open={quiz !== null} onOpenChange={onOpenChange}>
      {quiz && (
        <RemovalForm
          key={quiz.id}
          quiz={quiz}
          onOpenChange={onOpenChange}
          onCompleted={onCompleted}
        />
      )}
    </Dialog>
  );
}

function RemovalForm({
  quiz,
  onOpenChange,
  onCompleted,
}: {
  quiz: DeleteQuizTarget;
  onOpenChange: (open: boolean) => void;
  onCompleted: (archived: boolean) => void;
}) {
  const client = useQueryClient();
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"archive" | "remove">("archive");
  const impact = useQuery({
    queryKey: ["admin", "quiz-removal", quiz.id],
    staleTime: 0,
    queryFn: () =>
      apiFetch<{ data: Impact }>(`/admin/quizzes/${quiz.id}`).then((res) => res.data),
  });
  const action = impact.data?.removedAt ? "restore" : mode;
  const input = quizRemovalSchema.safeParse({
    action,
    title: typed,
    reason,
    revision: impact.data?.revision,
  });
  const mutation = useMutation({
    mutationFn: async () => {
      const body = quizRemovalSchema.parse({
        action,
        title: typed,
        reason,
        revision: impact.data?.revision,
      });
      return apiFetch(`/admin/quizzes/${quiz.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["teacher", "quizzes"] }),
        client.invalidateQueries({ queryKey: ["admin", "quiz-removal", quiz.id] }),
        client.invalidateQueries({ queryKey: ["admin", "scores"] }),
      ]);
      toast.success(
        action === "restore"
          ? "Quiz restored as unpublished"
          : action === "archive"
            ? "Quiz archived; scores preserved"
            : "Quiz removed; official scores recalculated",
      );
      onCompleted(action === "archive");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error.message);
      void impact.refetch();
    },
  });
  return (
    <DialogContent
      showCloseButton={!mutation.isPending}
      className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
      onInteractOutside={(event) => mutation.isPending && event.preventDefault()}
      onEscapeKeyDown={(event) => mutation.isPending && event.preventDefault()}
    >
      <DialogHeader className="text-left">
        <DialogTitle className="text-xl">
          {action === "restore" ? "Restore quiz" : "Manage quiz removal"}
        </DialogTitle>
        <DialogDescription className="break-words text-base">
          {quiz.title}
        </DialogDescription>
      </DialogHeader>
      {impact.isPending ? (
        <p role="status">Checking score impact…</p>
      ) : impact.isError ? (
        <div role="alert" className="space-y-2">
          <p>Could not check the impact. No changes have been made.</p>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => void impact.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <>
          {action !== "restore" && (
            <Tabs
              value={mode}
              onValueChange={(value) => setMode(value as "archive" | "remove")}
            >
              <TabsList className="grid h-auto w-full grid-cols-2">
                <TabsTrigger
                  disabled={mutation.isPending}
                  className="min-h-11"
                  value="archive"
                >
                  Archive
                </TabsTrigger>
                <TabsTrigger
                  disabled={mutation.isPending}
                  className="min-h-11"
                  value="remove"
                >
                  Remove
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <p className="text-base text-sub">
            {action === "archive"
              ? "Stop new attempts and keep official scores unchanged. Students can finish attempts already started."
              : action === "remove"
                ? "Hide this quiz and exclude its results from CGPA, Post-UTME and leaderboards. Affected weekly records are recalculated. You can restore it later."
                : "Restore this quiz as unpublished. Eligible released results count again immediately; test quizzes remain excluded. Republish separately when ready."}
          </p>
          <dl className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-canvas p-3 text-center text-base">
            <div>
              <dt className="text-sub">Students</dt>
              <dd className="font-semibold">{impact.data?.students}</dd>
            </div>
            <div>
              <dt className="text-sub">Attempts</dt>
              <dd className="font-semibold">{impact.data?.attempts}</dd>
            </div>
            <div>
              <dt className="text-sub">Released</dt>
              <dd className="font-semibold">{impact.data?.released}</dd>
            </div>
          </dl>
          <p className="text-base text-sub">
            Questions, answers and submissions are retained. Existing course/weekend quiz
            copies and their scores stay unchanged.
          </p>
          {impact.data?.isTest && (
            <p className="text-base font-medium">
              Marked as a test: never included in official scores or future weekend pools.
            </p>
          )}
          <div className="space-y-2">
            <Label className="text-base" htmlFor="quiz-removal-reason">
              Reason
            </Label>
            <Input
              id="quiz-removal-reason"
              className="min-h-11 text-base"
              value={reason}
              maxLength={1000}
              disabled={mutation.isPending}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why are you making this change?"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-base" htmlFor="quiz-removal-title">
              Type the exact quiz title to confirm
            </Label>
            <Input
              id="quiz-removal-title"
              className="min-h-11 text-base"
              value={typed}
              autoComplete="off"
              disabled={mutation.isPending}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          {Boolean(impact.data?.audit?.length) && (
            <details className="rounded-xl border border-line p-3 text-base">
              <summary className="min-h-11 cursor-pointer">Removal history</summary>
              <ul className="space-y-3 break-words">
                {impact.data?.audit
                  .slice()
                  .reverse()
                  .map((event, i) => (
                    <li key={i}>
                      <strong>{event.action}</strong> ·{" "}
                      {new Date(event.at).toLocaleString("en-NG", {
                        timeZone: "Africa/Lagos",
                      })}
                      <p className="text-sub">{event.reason}</p>
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </>
      )}
      <DialogFooter className="gap-2">
        <Button
          variant="outline"
          className="min-h-11 text-base"
          disabled={mutation.isPending}
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          className="min-h-11 text-base"
          variant={action === "remove" ? "destructive" : "default"}
          disabled={
            !impact.data ||
            impact.isFetching ||
            mutation.isPending ||
            !input.success ||
            typed.trim() !== impact.data.title.trim()
          }
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending
            ? "Saving…"
            : action === "restore"
              ? "Restore quiz"
              : action === "archive"
                ? "Archive quiz"
                : "Remove quiz"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
