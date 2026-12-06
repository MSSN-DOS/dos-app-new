"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/auth/client-fetch";

type ReadinessStatus =
  "manual" | "generated" | "fallback" | "missing" | "error" | "pending";
interface CourseReadinessRow {
  courseId: number;
  courseCode: string;
  courseTitle: string;
  status: ReadinessStatus;
  quizId: number | null;
  questionCount: number;
  poolSize: number;
  currentWeekCount: number;
  sourceQuizCount: number;
  draftQuizCount: number;
  message: string | null;
}
interface ReadinessResponse {
  weekStart: string;
  data: CourseReadinessRow[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
const STATUS: Record<ReadinessStatus, { label: string; style: string }> = {
  manual: { label: "Published", style: "border-brand/25 bg-brand/10 text-brand" },
  generated: { label: "Generated", style: "border-brand/25 bg-brand/10 text-brand" },
  fallback: {
    label: "Older questions used",
    style: "border-gold/30 bg-gold/10 text-gold",
  },
  missing: { label: "No questions", style: "border-ruby/30 bg-ruby/10 text-ruby" },
  error: { label: "Needs attention", style: "border-ruby/30 bg-ruby/10 text-ruby" },
  pending: { label: "Pending", style: "border-line bg-canvas text-sub" },
};
function ReadinessBadge({ row }: { row: CourseReadinessRow }) {
  const draftOnly =
    row.draftQuizCount > 0 && (row.status === "pending" || row.status === "missing");
  const item = draftOnly
    ? { label: "Draft only", style: "border-gold/30 bg-gold/10 text-gold" }
    : STATUS[row.status];
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${item.style}`}
    >
      {item.label}
    </span>
  );
}

export function CourseQuizReadiness() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", "quizzes", "weekly", page],
    queryFn: () =>
      apiFetch<ReadinessResponse>(`/admin/quizzes/weekly?page=${page}&pageSize=10`),
  });
  const generation = useMutation({
    mutationFn: (courseId?: number) =>
      apiFetch("/admin/quizzes/weekly", {
        method: "POST",
        body: JSON.stringify(courseId ? { courseId } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "quizzes", "weekly"] });
      void queryClient.invalidateQueries({ queryKey: ["teacher", "quizzes"] });
      toast.success("Generation checked. Course status updated.");
    },
  });
  const rows = query.data?.data ?? [];
  function rowActions(row: CourseReadinessRow) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {row.quizId && (
          <Button
            asChild
            variant="outline"
            className="min-h-11 rounded-xl border-line bg-panel"
          >
            <Link href={`/admin/quizzes/${row.quizId}`}>View quiz</Link>
          </Button>
        )}
        {(row.status === "missing" ||
          row.status === "error" ||
          row.status === "pending") && (
          <Button
            variant="ghost"
            className="min-h-11 rounded-xl text-brand"
            disabled={generation.isPending}
            aria-label={`Check generation for ${row.courseCode}`}
            onClick={() => generation.mutate(row.courseId)}
          >
            {generation.isPending && generation.variables === row.courseId
              ? "Checking…"
              : "Check again"}
          </Button>
        )}
      </div>
    );
  }
  return (
    <section
      className="mt-8 min-w-0 space-y-4 rounded-2xl border border-line bg-panel p-4 text-ink sm:p-5"
      aria-labelledby="course-readiness-heading"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            id="course-readiness-heading"
            className="text-xl font-semibold"
            style={{ fontFamily: "var(--font-fraunces), serif" }}
          >
            Saturday course quizzes
          </h2>
          <p className="mt-2 max-w-2xl text-base text-sub">
            Current course coverage for the weekly quiz. Missing sources and older
            questions are flagged here.
          </p>
          {query.data && (
            <p className="mt-2 text-sm text-sub">
              Week of {query.data.weekStart} · Africa/Lagos · {query.data.meta.total}{" "}
              eligible {query.data.meta.total === 1 ? "course" : "courses"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="min-h-11 rounded-xl border-line bg-panel"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
            aria-label="Refresh course quiz status"
          >
            <RefreshCw className={`size-4 ${query.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            className="min-h-11 rounded-xl bg-brand text-white hover:bg-brand-hover"
            disabled={
              generation.isPending ||
              query.isPending ||
              query.isError ||
              query.data?.meta.total === 0
            }
            onClick={() => generation.mutate(undefined)}
          >
            {generation.isPending && generation.variables === undefined
              ? "Checking…"
              : "Check generation"}
          </Button>
        </div>
      </div>
      {generation.isError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-ruby/30 bg-ruby/10 p-3 text-base text-ruby"
        >
          <AlertCircle className="mt-1 size-4 shrink-0" />
          <p>
            {generation.error.message || "Generation could not be checked. Try again."}
          </p>
        </div>
      )}
      {query.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading course quiz status"
          className="space-y-2"
        >
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <div role="alert" className="rounded-xl border border-ruby/30 p-4">
          <p className="text-base text-sub">Course quiz status could not be loaded.</p>
          <Button
            variant="outline"
            className="mt-3 min-h-11"
            onClick={() => void query.refetch()}
          >
            Retry status
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-5 text-base text-sub">
          No courses are eligible in the current academic session and semester.
        </p>
      ) : (
        <>
          <ul className="space-y-3 lg:hidden" aria-label="Course quiz readiness">
            {rows.map((row) => (
              <li
                key={row.courseId}
                className="min-w-0 space-y-3 rounded-xl border border-line p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{row.courseCode}</p>
                  <ReadinessBadge row={row} />
                </div>
                <p className="break-words text-base text-sub">{row.courseTitle}</p>
                <p className="text-sm text-sub">
                  {row.questionCount} quiz questions · {row.currentWeekCount} from this
                  week · {row.poolSize} eligible
                </p>
                {row.draftQuizCount > 0 && (
                  <p className="text-sm text-sub">
                    {row.draftQuizCount} unpublished course{" "}
                    {row.draftQuizCount === 1 ? "quiz" : "quizzes"}
                  </p>
                )}
                {row.message && (
                  <p
                    className={`text-base ${row.status === "missing" || row.status === "error" ? "text-ruby" : "text-sub"}`}
                  >
                    {row.message}
                  </p>
                )}
                {rowActions(row)}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-hidden rounded-xl border border-line lg:block">
            <Table aria-label="Course quiz readiness">
              <TableHeader>
                <TableRow className="border-line bg-canvas/60">
                  <TableHead className="h-12 text-sub">Course</TableHead>
                  <TableHead className="text-sub">Status</TableHead>
                  <TableHead className="text-sub">Questions</TableHead>
                  <TableHead className="text-sub">Sources</TableHead>
                  <TableHead className="text-right text-sub">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.courseId} className="border-line">
                    <TableCell className="max-w-64 whitespace-normal py-4">
                      <p className="text-base font-semibold">{row.courseCode}</p>
                      <p className="mt-1 break-words text-sm text-sub">
                        {row.courseTitle}
                      </p>
                    </TableCell>
                    <TableCell className="max-w-72 whitespace-normal">
                      <ReadinessBadge row={row} />
                      {row.message && (
                        <p className="mt-2 text-sm text-sub">{row.message}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-sub">
                      {row.questionCount} in quiz
                    </TableCell>
                    <TableCell className="whitespace-normal text-sub">
                      <p>{row.currentWeekCount} in source history</p>
                      <p className="mt-1 text-sm">
                        {row.poolSize} eligible · {row.sourceQuizCount} source quizzes
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">{rowActions(row)}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {query.data && query.data.meta.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Course readiness pagination"
            >
              <Button
                variant="outline"
                className="min-h-11"
                aria-label="Previous course page"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage((value) => value - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <p className="text-sm text-sub">
                Page {query.data.meta.page} of {query.data.meta.totalPages}
              </p>
              <Button
                variant="outline"
                className="min-h-11"
                aria-label="Next course page"
                disabled={page >= query.data.meta.totalPages || query.isFetching}
                onClick={() => setPage((value) => value + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
