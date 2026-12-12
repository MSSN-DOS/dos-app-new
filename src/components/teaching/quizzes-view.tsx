"use client";

import { useQuery } from "@tanstack/react-query";
import {
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  Search,
  SearchX,
  Layers,
  Plus,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { QuizActivity } from "@/components/admin/quiz-activity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/auth/client-fetch";
import { DeleteQuizDialog, type DeleteQuizTarget } from "./delete-quiz-dialog";
import { NewQuizDialog } from "./new-quiz-dialog";
import { QuizPreviewAction } from "./quiz-preview-action";
import { useAuthoringSubjects } from "./use-authoring-subjects";

type QuizRow = {
  id: number;
  title: string;
  quizType: "topic" | "course";
  courseId: number | null;
  jambSubjectId: number | null;
  topicId: number | null;
  weekStart: string | null;
  questionCount: number;
  status: "draft" | "published";
  hasAttempts: boolean;
  removedAt?: string | null;
  isTest?: boolean;
  courseCode: string | null;
  subjectName: string | null;
};
type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };
type PaginatedQuizzes = { data: QuizRow[]; meta: PageMeta };
type FilterTab = "all" | "topic" | "course" | "draft" | "removed" | "activity";
const ALL = "__all__";
const PAGE_SIZE = 10;
const TYPE_LABEL = { topic: "Topic Quiz", course: "Course Quiz" } as const;
const SERIF = { fontFamily: "var(--font-fraunces), serif" } as const;

function QuizStatus({ quiz }: { quiz: QuizRow }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${quiz.status === "published" ? "border-brand/25 bg-brand/10 text-brand" : "border-line bg-canvas text-sub"}`}
    >
      {quiz.removedAt
        ? "Removed"
        : quiz.isTest
          ? "Test"
          : quiz.status === "published"
            ? "Published"
            : quiz.hasAttempts
              ? "Archived"
              : "Draft"}
    </span>
  );
}

// Both authoring roles use the same catalogue, create flow and preview.
export function QuizzesView({
  basePath,
  initialTab = "all",
}: {
  basePath: string;
  initialTab?: "all" | "activity";
}) {
  const router = useRouter();
  const [filterTab, setFilterTab] = useState<FilterTab>(
    basePath.startsWith("/admin") ? initialTab : "all",
  );
  const [filterCourse, setFilterCourse] = useState(ALL);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleting, setDeleting] = useState<DeleteQuizTarget | null>(null);
  const isAdmin = basePath.startsWith("/admin");
  const {
    courses,
    isError: subjectsError,
    refetch: refetchSubjects,
  } = useAuthoringSubjects();

  const quizzesQuery = useQuery({
    queryKey: ["teacher", "quizzes", filterTab, filterCourse, search, page],
    enabled: filterTab !== "activity",
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (filterTab === "topic" || filterTab === "course") params.set("type", filterTab);
      if (filterTab === "removed") params.set("removed", "removed");
      if (filterTab === "draft") params.set("status", "draft");
      if (filterCourse !== ALL) params.set("courseId", filterCourse);
      if (search) params.set("search", search);
      return apiFetch<PaginatedQuizzes>(`/teacher/quizzes?${params}`).then((result) => ({
        ...result,
        data: result.data ?? [],
      }));
    },
  });
  const quizzes = quizzesQuery.data?.data ?? [];
  const total = quizzesQuery.data?.meta.total ?? 0;
  const filtersActive = filterTab !== "all" || filterCourse !== ALL || search !== "";

  function clearFilters() {
    setFilterTab("all");
    setFilterCourse(ALL);
    setSearch("");
    setSearchInput("");
    setPage(1);
  }
  function actions(quiz: QuizRow) {
    if (quiz.removedAt)
      return (
        <Button variant="outline" className="min-h-11" onClick={() => setDeleting(quiz)}>
          <RotateCcw className="size-4" />
          Restore
        </Button>
      );
    return (
      <div className="flex flex-wrap items-center gap-1">
        <QuizPreviewAction id={quiz.id} />
        <Button
          variant="outline"
          className="min-h-11 rounded-xl border-line bg-panel text-ink hover:bg-canvas"
          onClick={() => router.push(`${basePath}/${quiz.id}`)}
          aria-label={`Open ${quiz.title}`}
        >
          <Pencil className="size-4" />
          Open
        </Button>
        {isAdmin && (
          <Button
            variant="ghost"
            className={`min-h-11 min-w-11 rounded-xl ${quiz.hasAttempts ? "text-sub" : "text-ruby hover:bg-ruby/10 hover:text-ruby"}`}
            aria-label={`Manage removal of ${quiz.title}`}
            onClick={() => setDeleting(quiz)}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6 text-ink">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight" style={SERIF}>
            Quizzes
          </h1>
          <p className="mt-2 text-base text-sub">
            Create, manage and preview your assessments.
          </p>
        </div>
        <Button
          className="min-h-11 shrink-0 rounded-xl bg-brand px-5 text-base text-white hover:bg-brand-hover sm:text-sm"
          onClick={() => setEditorOpen(true)}
        >
          <Plus className="size-4" />
          New quiz
        </Button>
      </header>

      <Tabs
        value={filterTab}
        onValueChange={(value) => {
          setFilterTab(value as FilterTab);
          setPage(1);
          if (isAdmin)
            window.history.replaceState(
              null,
              "",
              value === "activity" ? `${basePath}?tab=activity` : basePath,
            );
        }}
        className="gap-4"
      >
        <div className="space-y-4 rounded-2xl border border-line bg-panel p-4">
          <TabsList
            className="flex h-auto! min-h-11 w-full min-w-0 flex-wrap justify-start bg-canvas p-1"
            aria-label="Quiz filters"
          >
            {(
              [
                ["all", "All"],
                ["topic", "Topic"],
                ["course", "Course"],
                ["draft", "Drafts"],
                ...(isAdmin
                  ? [
                      ["removed", "Removed"] as const,
                      ["activity", "Quiz Activity"] as const,
                    ]
                  : []),
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="min-h-11 flex-none px-3 text-sm data-active:bg-panel data-active:text-ink"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {filterTab !== "activity" && (
            <>
              <div className="flex flex-col gap-3 sm:flex-row">
                <form
                  className="flex min-w-0 flex-1 gap-2"
                  role="search"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setSearch(searchInput.trim());
                    setPage(1);
                  }}
                >
                  <div className="relative min-w-0 flex-1">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sub"
                    />
                    <Input
                      aria-label="Search quizzes"
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                      maxLength={200}
                      type="search"
                      placeholder="Search quizzes"
                      className="min-h-11 rounded-xl border-line bg-canvas pl-10 text-base sm:text-sm"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    className="min-h-11 rounded-xl border-line bg-panel"
                  >
                    Search
                  </Button>
                </form>
                <Select
                  value={filterCourse}
                  onValueChange={(value) => {
                    setFilterCourse(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    className="h-11! w-full min-w-0 rounded-xl border-line bg-canvas text-base sm:w-56 sm:text-sm"
                    aria-label="Filter by course"
                  >
                    <SelectValue placeholder="All courses" />
                  </SelectTrigger>
                  <SelectContent className="border-line bg-panel text-ink">
                    <SelectItem value={ALL} className="min-h-11">
                      All courses
                    </SelectItem>
                    {courses.map((course) => (
                      <SelectItem
                        key={course.id}
                        value={String(course.id)}
                        className="min-h-11"
                      >
                        {course.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {filtersActive && (
                  <Button
                    variant="ghost"
                    className="min-h-11 rounded-xl text-sub"
                    onClick={clearFilters}
                  >
                    <X className="size-4" />
                    Clear
                  </Button>
                )}
              </div>
              {subjectsError && (
                <div
                  className="flex flex-wrap items-center gap-2 text-base text-sub"
                  role="alert"
                >
                  Course filters could not be loaded.
                  <Button
                    variant="ghost"
                    className="min-h-11"
                    onClick={() => void refetchSubjects()}
                  >
                    Retry courses
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        {filterTab === "activity" ? (
          <TabsContent value="activity" className="min-w-0">
            <QuizActivity />
          </TabsContent>
        ) : (
          <TabsContent value={filterTab} className="min-w-0 space-y-3">
            <p className="text-sm text-sub" role="status" aria-live="polite">
              {quizzesQuery.isPending
                ? "Loading quizzes…"
                : quizzesQuery.isError
                  ? "Quizzes unavailable"
                  : `${total} ${total === 1 ? "quiz" : "quizzes"}${filtersActive ? " found" : ""}`}
            </p>
            {quizzesQuery.isPending ? (
              <div className="space-y-3" aria-hidden>
                <Skeleton className="h-36 w-full rounded-2xl" />
                <Skeleton className="h-36 w-full rounded-2xl" />
                <Skeleton className="h-36 w-full rounded-2xl" />
              </div>
            ) : quizzesQuery.isError ? (
              <div
                role="alert"
                className="rounded-2xl border border-ruby/30 bg-panel p-6 text-center"
              >
                <p className="text-base font-medium">Could not load quizzes</p>
                <p className="mt-2 text-base text-sub">{quizzesQuery.error.message}</p>
                <Button
                  variant="outline"
                  className="mt-4 min-h-11 rounded-xl"
                  onClick={() => void quizzesQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : quizzes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-panel px-5 py-12 text-center">
                <div className="mx-auto grid size-12 place-items-center rounded-xl bg-canvas">
                  <SearchX className="size-6 text-sub" />
                </div>
                <h2 className="mt-4 text-xl font-semibold" style={SERIF}>
                  {filtersActive ? "No matching quizzes" : "Your first quiz starts here"}
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-base text-sub">
                  {filtersActive
                    ? "Try another search or clear your filters."
                    : "Choose a course and topic, then add your questions in the editor."}
                </p>
                <Button
                  className="mt-5 min-h-11 rounded-xl"
                  variant={filtersActive ? "outline" : "default"}
                  onClick={filtersActive ? clearFilters : () => setEditorOpen(true)}
                >
                  {filtersActive ? (
                    "Clear filters"
                  ) : (
                    <>
                      <Plus className="size-4" />
                      New quiz
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <>
                <div className="grid gap-3 lg:hidden">
                  {quizzes.map((quiz) => (
                    <article
                      key={quiz.id}
                      className="min-w-0 rounded-2xl border border-line bg-panel p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h2
                          className="min-w-0 break-words text-lg font-semibold leading-snug"
                          style={SERIF}
                        >
                          {quiz.title}
                        </h2>
                        <QuizStatus quiz={quiz} />
                      </div>
                      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-sub">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="size-4" />
                          {TYPE_LABEL[quiz.quizType]}
                        </span>
                        <span aria-hidden>·</span>
                        <span>{quiz.courseCode ?? quiz.subjectName ?? "Unassigned"}</span>
                      </p>
                      <p className="mt-1 text-sm text-sub">
                        {quiz.questionCount} questions
                        {quiz.weekStart ? ` · Week of ${quiz.weekStart}` : ""}
                      </p>
                      <div className="mt-4 border-t border-line pt-3">
                        {actions(quiz)}
                      </div>
                    </article>
                  ))}
                </div>
                <div className="hidden overflow-hidden rounded-2xl border border-line bg-panel lg:block">
                  <Table aria-label="Quizzes">
                    <TableHeader>
                      <TableRow className="border-line bg-canvas/50">
                        <TableHead className="h-12 pl-5 text-sub">Quiz</TableHead>
                        <TableHead className="text-sub">Course / subject</TableHead>
                        <TableHead className="text-sub">Status</TableHead>
                        <TableHead className="pr-5 text-right text-sub">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {quizzes.map((quiz) => (
                        <TableRow
                          key={quiz.id}
                          className="border-line hover:bg-canvas/40"
                        >
                          <TableCell className="max-w-sm py-4 pl-5">
                            <p className="whitespace-normal break-words text-base font-semibold">
                              {quiz.title}
                            </p>
                            <p className="mt-1 text-sm text-sub">
                              {TYPE_LABEL[quiz.quizType]} · {quiz.questionCount} questions
                            </p>
                          </TableCell>
                          <TableCell className="text-sub">
                            <p>{quiz.courseCode ?? quiz.subjectName ?? "Unassigned"}</p>
                            {quiz.weekStart && (
                              <p className="mt-1 text-sm">Week of {quiz.weekStart}</p>
                            )}
                          </TableCell>
                          <TableCell>
                            <QuizStatus quiz={quiz} />
                          </TableCell>
                          <TableCell className="pr-5">
                            <div className="flex justify-end">{actions(quiz)}</div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
            {quizzesQuery.data && quizzesQuery.data.meta.totalPages > 1 && (
              <nav
                className="flex items-center justify-between gap-2 pt-2"
                aria-label="Quizzes pagination"
              >
                <Button
                  variant="outline"
                  className="min-h-11 rounded-xl px-3"
                  aria-label="Previous page"
                  disabled={page <= 1 || quizzesQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  <ChevronLeft className="size-4" />
                  <span className="hidden sm:inline">Previous</span>
                </Button>
                <span className="text-sm tabular-nums text-sub">
                  Page {quizzesQuery.data.meta.page} of{" "}
                  {quizzesQuery.data.meta.totalPages}
                </span>
                <Button
                  variant="outline"
                  className="min-h-11 rounded-xl px-3"
                  aria-label="Next page"
                  disabled={
                    page >= quizzesQuery.data.meta.totalPages || quizzesQuery.isFetching
                  }
                  onClick={() => setPage((current) => current + 1)}
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="size-4" />
                </Button>
              </nav>
            )}
          </TabsContent>
        )}
      </Tabs>
      <NewQuizDialog open={editorOpen} onOpenChange={setEditorOpen} basePath={basePath} />
      {isAdmin && (
        <DeleteQuizDialog
          quiz={deleting}
          onOpenChange={(open) => !open && setDeleting(null)}
          onCompleted={(archived) => {
            if (!archived && page > 1 && quizzes.length <= 1) setPage(page - 1);
          }}
        />
      )}
    </div>
  );
}
