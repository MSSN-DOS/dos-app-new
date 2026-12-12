"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { QuizReview } from "@/components/teaching/quiz-attempt-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/auth/client-fetch";

type AttemptChoice = {
  id: number;
  quizId: number;
  attemptNumber: number;
  attemptedAt: string | null;
  score?: number;
  bestScore?: number;
  scoreStatus: "awaiting_grading" | "held" | "hidden" | "released";
};
type AttemptChoices = {
  data: AttemptChoice[];
  meta: { totalPages: number; page: number };
};

export default function QuizReviewPage() {
  const { id, attemptId } = useParams<{ id: string; attemptId: string }>();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["review-attempts", id, page],
    queryFn: () =>
      apiFetch<AttemptChoices>(`/me/attempts?quizId=${id}&page=${page}&pageSize=20`),
  });
  const attempts = query.data?.data ?? [];
  const currentOnPage = attempts.some((attempt) => attempt.id === Number(attemptId));
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button asChild variant="ghost" className="min-h-11 px-0 text-base">
        <Link href="/history">
          <ArrowLeft className="size-4" />
          Back to history
        </Link>
      </Button>
      <div className="space-y-3 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <label id="attempt-switch-label" className="block text-base font-medium text-ink">
          Switch attempt
        </label>
        {query.isPending ? (
          <Skeleton className="h-11 w-full" />
        ) : query.isError ? (
          <div role="alert" className="space-y-2 text-base text-sub">
            <p>Attempts could not be loaded.</p>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => void query.refetch()}
            >
              Retry attempts
            </Button>
          </div>
        ) : (
          <Select
            value={attemptId}
            onValueChange={(value) => router.push(`/quizzes/${id}/review/${value}`)}
          >
            <SelectTrigger
              aria-labelledby="attempt-switch-label"
              className="min-h-11 w-full text-base"
            >
              <SelectValue placeholder="Choose an attempt" />
            </SelectTrigger>
            <SelectContent>
              {!currentOnPage && (
                <SelectItem value={attemptId}>Current attempt</SelectItem>
              )}
              {attempts.map((attempt) => (
                <SelectItem key={attempt.id} value={String(attempt.id)}>
                  Attempt {attempt.attemptNumber} ·{" "}
                  {attempt.scoreStatus === "released"
                    ? "Released"
                    : attempt.scoreStatus === "hidden"
                      ? "Result hidden"
                      : attempt.scoreStatus === "awaiting_grading"
                        ? "Awaiting grading"
                        : "Awaiting release"}
                  {attempt.score !== undefined && attempt.score === attempt.bestScore
                    ? " · Best released"
                    : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {query.data && query.data.meta.totalPages > 1 && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={page <= 1 || query.isFetching}
              onClick={() => setPage((value) => value - 1)}
            >
              Newer attempts
            </Button>
            <span className="text-base text-sub">
              Page {page} of {query.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={page >= query.data.meta.totalPages || query.isFetching}
              onClick={() => setPage((value) => value + 1)}
            >
              Older attempts
            </Button>
          </div>
        )}
      </div>
      <QuizReview key={attemptId} quizId={id} attemptId={Number(attemptId)} />
    </div>
  );
}
