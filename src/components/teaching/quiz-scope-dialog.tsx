"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/auth/client-fetch";
import { quizScopeSchema, type QuizScopeDetails } from "@/lib/validation/quiz-scope";
import { useAuthoringSubjects } from "./use-authoring-subjects";

export function useQuizScope(quizId: number, enabled = true) {
  return useQuery({
    queryKey: ["quiz-scope", quizId],
    queryFn: async () =>
      (await apiFetch<{ data: QuizScopeDetails }>(`/teacher/quizzes/${quizId}/scope`))
        .data,
    enabled,
    refetchOnWindowFocus: false,
  });
}

interface ScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quizId: number;
  revision: number;
  onSaved: (scope: QuizScopeDetails) => void;
}
export function QuizScopeDialog(props: ScopeDialogProps) {
  const query = useQuizScope(props.quizId, props.open);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!saving) props.onOpenChange(open);
      }}
    >
      <DialogContent
        showCloseButton={!saving}
        className="max-h-[85dvh] overflow-y-auto border border-line bg-panel text-ink sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">Change course and topic</DialogTitle>
          <DialogDescription className="text-base text-sub">
            Your questions and settings stay in this draft. Check that they suit the new
            course before publishing.
          </DialogDescription>
        </DialogHeader>
        {query.isPending ? (
          <div aria-busy="true" aria-label="Loading quiz course">
            <Skeleton className="h-12 w-full" />
          </div>
        ) : query.isError ? (
          <div role="alert" className="space-y-3">
            <p className="text-base text-ruby">Could not load this quiz’s course.</p>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => void query.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <ScopeForm
            key={`${props.quizId}-${props.open}`}
            {...props}
            initial={query.data}
            onBusyChange={setSaving}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
function ScopeForm({
  quizId,
  revision,
  initial,
  onSaved,
  onOpenChange,
  onBusyChange,
}: ScopeDialogProps & {
  initial: QuizScopeDetails;
  onBusyChange: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const subjects = useAuthoringSubjects();
  const [courseId, setCourseId] = useState(initial.courseId);
  const [jambSubjectId, setJambSubjectId] = useState(initial.jambSubjectId);
  const [topicId, setTopicId] = useState(initial.topicId);
  const topics = useQuery({
    queryKey: ["quiz-scope-topics", courseId],
    queryFn: async () =>
      (
        await apiFetch<{ data: { id: number; title: string; courseId: number }[] }>(
          `/teacher/topics?courseId=${courseId}`,
        )
      ).data,
    enabled: initial.quizType === "topic" && courseId !== null,
  });
  const input = { revision, courseId, topicId, jambSubjectId };
  const validation = quizScopeSchema.safeParse(input);
  const mutation = useMutation({
    onMutate: () => onBusyChange(true),
    onSettled: () => onBusyChange(false),
    mutationFn: async () =>
      (
        await apiFetch<{ data: QuizScopeDetails }>(`/teacher/quizzes/${quizId}/scope`, {
          method: "PATCH",
          body: JSON.stringify(quizScopeSchema.parse(input)),
        })
      ).data,
    onSuccess: async (scope) => {
      client.setQueryData(["quiz-scope", quizId], scope);
      // Keep cached builder metadata in sync without replacing local question edits.
      client.setQueryData<Record<string, unknown>>(
        ["quiz-builder", String(quizId)],
        (old) =>
          old
            ? {
                ...old,
                revision: scope.revision,
                courseId: scope.courseId,
                jambSubjectId: scope.jambSubjectId,
              }
            : old,
      );
      await client.invalidateQueries({ queryKey: ["quizzes"] });
      onSaved(scope);
      onOpenChange(false);
    },
  });
  const topicNeeded = initial.quizType === "topic";
  const blocked =
    mutation.isPending ||
    subjects.isPending ||
    subjects.isError ||
    !validation.success ||
    (topicNeeded &&
      (topicId === null ||
        topics.isPending ||
        topics.isError ||
        !topics.data?.some((topic) => topic.id === topicId)));
  const selectClass =
    "min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!blocked) mutation.mutate();
      }}
    >
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
        {initial.courseId !== null ? (
          <label className="grid gap-2 text-base font-medium">
            Course
            <select
              aria-label="Course"
              className={selectClass}
              value={courseId ?? ""}
              disabled={subjects.isPending || subjects.isError}
              onChange={(event) => {
                setCourseId(Number(event.target.value));
                setTopicId(null);
              }}
            >
              <option value="" disabled>
                Choose a course
              </option>
              {subjects.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} · {course.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="grid gap-2 text-base font-medium">
            JAMB subject
            <select
              aria-label="JAMB subject"
              className={selectClass}
              value={jambSubjectId ?? ""}
              disabled={subjects.isPending || subjects.isError}
              onChange={(event) => setJambSubjectId(Number(event.target.value))}
            >
              <option value="" disabled>
                Choose a subject
              </option>
              {subjects.jambSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {subjects.isError && (
          <div role="alert" className="space-y-2 text-base">
            <p>Could not load your assigned subjects.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void subjects.refetch()}
            >
              Retry subjects
            </Button>
          </div>
        )}
        {topicNeeded && (
          <label className="grid gap-2 text-base font-medium">
            Topic
            <select
              aria-label="Topic"
              className={selectClass}
              value={topicId ?? ""}
              disabled={courseId === null || topics.isPending || topics.isError}
              onChange={(event) => setTopicId(Number(event.target.value))}
            >
              <option value="" disabled>
                {topics.isPending ? "Loading topics…" : "Choose a topic"}
              </option>
              {topics.data?.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {topicNeeded && topics.isError && (
          <div role="alert" className="space-y-2 text-base">
            <p>Could not load topics for this course.</p>
            <Button type="button" variant="outline" onClick={() => void topics.refetch()}>
              Retry topics
            </Button>
          </div>
        )}
        {topicNeeded && topics.isSuccess && topics.data.length === 0 && (
          <p className="text-base text-sub">
            No topics are available for this course. Add a topic first or choose another
            course.
          </p>
        )}
      </fieldset>
      {mutation.isError && (
        <p role="alert" className="text-base text-ruby">
          {mutation.error.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 text-base"
          disabled={mutation.isPending}
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button type="submit" className="min-h-11 text-base" disabled={blocked}>
          {mutation.isPending && <Spinner />}Save changes
        </Button>
      </div>
    </form>
  );
}
