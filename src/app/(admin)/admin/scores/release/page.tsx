"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Search,
  Send,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CourseQuizReadiness } from "@/components/admin/course-quiz-readiness";
import { QuizPreviewAction } from "@/components/teaching/quiz-preview-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiFetch } from "@/lib/auth/client-fetch";
import {
  activityStatus,
  type ActivityPagination,
  type QuizActivityDetailResponse,
  type QuizActivityResponse,
  type QuizActivityRow,
} from "@/lib/quizzes/activity";

const panel = "rounded-2xl border border-line bg-panel";
function date(value: string | null) {
  return value
    ? new Date(value).toLocaleString("en-NG", {
        timeZone: "Africa/Lagos",
        dateStyle: "medium",
        timeStyle: "short",
      }) + " WAT"
    : "Not recorded";
}
function Status({ row }: { row: QuizActivityRow }) {
  const label = activityStatus(row);
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${row.pending ? "border-gold/30 bg-gold/10 text-gold" : row.released ? "border-brand/25 bg-brand/10 text-brand" : "border-line bg-sunk text-sub"}`}
    >
      {label}
    </span>
  );
}
function Stats({
  items,
}: {
  items: { label: string; value: number; icon: typeof Users }[];
}) {
  return (
    <div className="my-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label} className={`${panel} p-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-sub">{label}</span>
            <Icon className="size-4 shrink-0 text-faint" />
          </div>
          <p className="mt-3 text-2xl font-semibold text-ink">{value.toLocaleString()}</p>
        </div>
      ))}
    </div>
  );
}
function Pager({
  meta,
  onPage,
}: {
  meta: ActivityPagination;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
      <p className="text-sm text-sub">
        {meta.total} records · Page {meta.page} of {meta.totalPages}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          disabled={meta.page <= 1}
          onClick={() => onPage(meta.page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPage(meta.page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
function QueryState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: Error | null;
  retry: () => void;
}) {
  if (loading)
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading quiz activity">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  return (
    <div className={`${panel} p-8 text-center`}>
      <p role="alert" className="text-base text-sub">
        {error?.message ?? "Could not load quiz activity."}
      </p>
      <Button className="mt-4 min-h-11" variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
export default function QuizActivityPage() {
  const [quizId, setQuizId] = useState<number | null>(null);
  if (quizId !== null)
    return <QuizActivityDetail key={quizId} id={quizId} back={() => setQuizId(null)} />;
  return <QuizActivityList open={setQuizId} />;
}
function QuizActivityList({ open }: { open: (id: number) => void }) {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [page, setPage] = useState(1);
  const status = tab === "readiness" ? "all" : tab;
  const query = useQuery({
    queryKey: ["admin", "quiz-activity", { search, type, status, page }],
    queryFn: () =>
      apiFetch<QuizActivityResponse>(
        `/admin/quiz-activity?${new URLSearchParams({ search, type, status, page: String(page) })}`,
      ),
    enabled: tab !== "readiness",
  });
  return (
    <div className="min-w-0">
      <AdminPageHeader
        kicker="Results & participation"
        title="Quiz Activity"
        description="Track published quizzes, student submissions and result releases in one place."
      />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value);
          setPage(1);
        }}
        className="mt-6"
      >
        <TabsList
          variant="line"
          className="h-auto w-full justify-start gap-4 overflow-x-auto rounded-none pb-2"
        >
          <TabsTrigger
            value="all"
            className="min-h-11 shrink-0 flex-none px-1 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
          >
            All activity
          </TabsTrigger>
          <TabsTrigger
            value="pending"
            className="min-h-11 shrink-0 flex-none px-1 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
          >
            Awaiting release
          </TabsTrigger>
          <TabsTrigger
            value="released"
            className="min-h-11 shrink-0 flex-none px-1 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
          >
            Released
          </TabsTrigger>
          <TabsTrigger
            value="readiness"
            className="min-h-11 shrink-0 flex-none px-1 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
          >
            Weekend readiness
          </TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-0">
          {tab === "readiness" ? (
            <div className="mt-6">
              <CourseQuizReadiness />
            </div>
          ) : (
            <>
              {query.data && (
                <Stats
                  items={[
                    { label: "Quizzes", value: query.data.meta.total, icon: Users },
                    {
                      label: "Submissions",
                      value: query.data.summary.submissions,
                      icon: Users,
                    },
                    {
                      label: "Pending results",
                      value: query.data.summary.pending,
                      icon: Clock3,
                    },
                    {
                      label: "Released results",
                      value: query.data.summary.released,
                      icon: CheckCircle2,
                    },
                  ]}
                />
              )}
              <section className={`${panel} mt-6 overflow-hidden`}>
                <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-faint" />
                    <Input
                      aria-label="Search quiz activity"
                      placeholder="Find a quiz, course or author"
                      className="min-h-11 pl-10 text-base"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                  <Select
                    value={type}
                    onValueChange={(value) => {
                      setType(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Quiz type"
                      className="min-h-11 w-full text-base sm:w-48"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All quiz types</SelectItem>
                      <SelectItem value="topic">Topic Quiz</SelectItem>
                      <SelectItem value="course">Course Quiz</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {query.isPending || query.isError ? (
                  <div className="p-4">
                    <QueryState
                      loading={query.isPending}
                      error={query.error}
                      retry={() => void query.refetch()}
                    />
                  </div>
                ) : query.data.data.length === 0 ? (
                  <div className="p-10 text-center">
                    <h2 className="text-lg font-semibold text-ink">
                      No matching quiz activity
                    </h2>
                    <p className="mt-2 text-base text-sub">
                      Published quizzes and their submissions appear here. Try another
                      search or filter.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="hidden lg:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="px-5">Quiz / course</TableHead>
                            <TableHead>Author / published</TableHead>
                            <TableHead>Students</TableHead>
                            <TableHead>Submissions</TableHead>
                            <TableHead>Results</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>
                              <span className="sr-only">Open quiz</span>
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {query.data.data.map((row) => (
                            <TableRow
                              key={row.id}
                              className="cursor-pointer"
                              onClick={() => open(row.id)}
                            >
                              <TableCell className="max-w-60 whitespace-normal px-5 py-5">
                                <button
                                  className="min-h-11 text-left font-semibold text-ink hover:text-brand"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    open(row.id);
                                  }}
                                >
                                  {row.title}
                                </button>
                                <p className="text-sm text-sub">
                                  {row.courseCode ?? row.subjectName} ·{" "}
                                  {row.quizType === "topic" ? "Topic" : "Course"}
                                </p>
                              </TableCell>
                              <TableCell className="max-w-48 whitespace-normal text-sub">
                                {row.author}
                                <p className="mt-1 text-xs text-faint">
                                  {date(row.publishedAt)}
                                </p>
                              </TableCell>
                              <TableCell>{row.students}</TableCell>
                              <TableCell>{row.submissions}</TableCell>
                              <TableCell>
                                <p>{row.released} released</p>
                                <p className="mt-1 text-xs text-sub">
                                  {row.pending} pending
                                </p>
                              </TableCell>
                              <TableCell>
                                <Status row={row} />
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  className="size-11"
                                  aria-label={`Open ${row.title}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    open(row.id);
                                  }}
                                >
                                  <ArrowUpRight className="size-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="divide-y divide-line lg:hidden">
                      {query.data.data.map((row) => (
                        <button
                          key={row.id}
                          className="block w-full p-5 text-left transition hover:bg-sunk"
                          onClick={() => open(row.id)}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="min-w-0 break-words text-base font-semibold text-ink">
                              {row.title}
                            </h2>
                            <ArrowUpRight className="size-5 shrink-0 text-faint" />
                          </div>
                          <p className="mt-2 text-sm text-sub">
                            {row.courseCode ?? row.subjectName} ·{" "}
                            {row.quizType === "topic" ? "Topic" : "Course"} Quiz
                          </p>
                          <p className="mt-2 text-sm text-sub">
                            {row.author} · {date(row.publishedAt)}
                          </p>
                          <dl className="my-4 grid grid-cols-3 gap-3 text-sm">
                            <div>
                              <dt className="text-faint">Students</dt>
                              <dd className="mt-1 font-semibold">{row.students}</dd>
                            </div>
                            <div>
                              <dt className="text-faint">Submissions</dt>
                              <dd className="mt-1 font-semibold">{row.submissions}</dd>
                            </div>
                            <div>
                              <dt className="text-faint">Pending</dt>
                              <dd className="mt-1 font-semibold">{row.pending}</dd>
                            </div>
                          </dl>
                          <Status row={row} />
                        </button>
                      ))}
                    </div>
                    <Pager meta={query.data.meta} onPage={setPage} />
                  </>
                )}
              </section>
              <p className="mt-3 text-sm text-faint">
                Counts include completed submissions only. Repeat attempts count as
                submissions, not extra students.
              </p>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
function QuizActivityDetail({ id, back }: { id: number; back: () => void }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState("participants");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const query = useQuery({
    queryKey: ["admin", "quiz-activity-detail", id, page],
    queryFn: () =>
      apiFetch<QuizActivityDetailResponse>(`/admin/quiz-activity/${id}?page=${page}`),
  });
  const release = useMutation({
    mutationFn: () =>
      apiFetch<{
        data: {
          releasedCount: number;
          recomputed: { cgpaUsers: number; postUtmeUsers: number }[];
        };
      }>("/admin/scores/release", {
        method: "POST",
        body: JSON.stringify({ quizId: id }),
      }),
    onSuccess: (response) => {
      setConfirm(false);
      void client.invalidateQueries({ queryKey: ["admin"] });
      toast.success(
        `${response.data.releasedCount} results released. Eligible official scores updated.`,
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const backButton = (
    <Button variant="ghost" className="mb-5 min-h-11 -ml-3" onClick={back}>
      <ArrowLeft className="size-4" />
      Back to Quiz Activity
    </Button>
  );
  if (!query.data)
    return (
      <div>
        {backButton}
        <QueryState
          loading={query.isPending}
          error={query.error}
          retry={() => void query.refetch()}
        />
      </div>
    );
  const { quiz, participants, history, historyAvailable } = query.data.data;
  const canRelease = quiz.pending > 0 && quiz.ungraded === 0 && !quiz.removedAt;
  return (
    <div className="min-w-0">
      {backButton}
      <AdminPageHeader
        kicker={`${quiz.courseCode ?? quiz.subjectName ?? "Quiz"} · ${quiz.quizType === "topic" ? "Topic" : "Course"} Quiz`}
        title={quiz.title}
        description={
          <>
            Created by {quiz.author} · Published {date(quiz.publishedAt)}
          </>
        }
        actions={<QuizPreviewAction id={id} />}
      />
      <div className="mt-4">
        <Status row={quiz} />
        {quiz.excludedFromScoring && (
          <span className="ml-2 text-sm text-sub">Excluded from official scoring</span>
        )}
      </div>
      <Stats
        items={[
          { label: "Participants", value: quiz.students, icon: Users },
          { label: "Submissions", value: quiz.submissions, icon: Users },
          { label: "Pending results", value: quiz.pending, icon: Clock3 },
          { label: "Released results", value: quiz.released, icon: CheckCircle2 },
        ]}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList variant="line" className="h-auto">
              <TabsTrigger
                value="participants"
                className="min-h-11 px-3 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
              >
                Participants
              </TabsTrigger>
              <TabsTrigger
                value="history"
                className="min-h-11 px-3 text-base data-[state=active]:text-brand data-[state=active]:after:bg-brand data-[state=active]:after:opacity-100"
              >
                Release history
              </TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="mt-0">
              {tab === "participants" ? (
                <div className={`${panel} mt-4 overflow-hidden`}>
                  <div className="flex flex-col gap-4 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-semibold text-ink">Student submissions</h2>
                      <p className="mt-1 text-base text-sub">
                        {quiz.pending} results awaiting release
                      </p>
                    </div>
                    <Button
                      className="min-h-11"
                      disabled={!canRelease || release.isPending}
                      onClick={() => setConfirm(true)}
                    >
                      <Send className="size-4" />
                      Release all results
                    </Button>
                  </div>
                  {quiz.ungraded > 0 && (
                    <p className="border-b border-line bg-gold/10 p-5 text-base text-gold">
                      {quiz.ungraded} submissions need teacher grading. Finish grading
                      before releasing this quiz.
                    </p>
                  )}
                  {quiz.removedAt && (
                    <p className="border-b border-line p-5 text-base text-sub">
                      This quiz is removed. Its submissions are preserved, but new result
                      releases are unavailable.
                    </p>
                  )}
                  {participants.length ? (
                    participants.map((p) => (
                      <div
                        key={p.userId}
                        className="border-b border-line last:border-b-0"
                      >
                        <button
                          aria-expanded={expanded.has(p.userId)}
                          aria-controls={`attempts-${p.userId}`}
                          onClick={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(p.userId)) next.delete(p.userId);
                              else next.add(p.userId);
                              return next;
                            })
                          }
                          className="flex min-h-20 w-full items-center gap-3 p-5 text-left hover:bg-sunk"
                        >
                          {expanded.has(p.userId) ? (
                            <ChevronDown className="size-4 shrink-0 text-faint" />
                          ) : (
                            <ChevronRight className="size-4 shrink-0 text-faint" />
                          )}
                          <span className="min-w-0 flex-1">
                            <b className="block break-words text-base font-medium text-ink">
                              {p.fullName}
                            </b>
                            <span className="mt-1 block break-words text-sm text-sub">
                              {p.identifier} · {p.attempts.length} attempts ·{" "}
                              {p.attempts.filter((a) => !a.releasedAt).length} pending
                            </span>
                          </span>
                        </button>
                        {expanded.has(p.userId) && (
                          <div
                            id={`attempts-${p.userId}`}
                            className="space-y-3 bg-sunk px-5 py-4 sm:pl-12"
                          >
                            {p.attempts.map((a) => (
                              <div
                                key={a.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4"
                              >
                                <div>
                                  <b className="text-base font-medium">
                                    Attempt {a.number}
                                  </b>
                                  <p className="mt-1 text-sm text-sub">
                                    {date(a.submittedAt)}
                                  </p>
                                  <p className="mt-1 text-sm text-sub">
                                    {a.score === null
                                      ? "Awaiting grading"
                                      : `Score ${Number(a.score)}%`}
                                  </p>
                                </div>
                                <span
                                  className={`rounded-full px-2.5 py-1 text-xs ${a.releasedAt ? "bg-brand/10 text-brand" : "bg-gold/10 text-gold"}`}
                                >
                                  {a.releasedAt ? "Released" : "Held"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-10 text-center">
                      <h3 className="text-lg font-semibold">No submissions yet</h3>
                      <p className="mt-2 text-base text-sub">
                        Students will appear here after submitting this quiz.
                      </p>
                    </div>
                  )}
                  <Pager meta={query.data.meta} onPage={setPage} />
                </div>
              ) : (
                <div className={`${panel} mt-4 p-5`}>
                  <h2 className="font-semibold">Publication & release history</h2>
                  {quiz.publishedAt && (
                    <div className="mt-4 border-l-2 border-line pl-4">
                      <b>Quiz published</b>
                      <p className="mt-1 text-sm text-sub">{date(quiz.publishedAt)}</p>
                    </div>
                  )}
                  {history.map((e, i) => (
                    <div
                      className="mt-5 border-l-2 border-line pl-4"
                      key={`${e.at}-${i}`}
                    >
                      <b className="capitalize">
                        {e.action === "release"
                          ? `${e.count ?? ""} results released`
                          : e.action}
                      </b>
                      <p className="mt-1 text-sm text-sub">
                        {e.actor} · {date(e.at)}
                      </p>
                    </div>
                  ))}
                  {!historyAvailable && (
                    <p className="mt-5 text-base text-sub">
                      No recorded release events yet. Earlier released results remain
                      counted above; actor details were not recorded for older releases.
                    </p>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </section>
        <aside className="space-y-4">
          <section className={`${panel} p-5`}>
            <h2 className="font-semibold">Release policy</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-sub">Scores & answers</dt>
                <dd className="text-right">After Admin release</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-sub">Official CGPA</dt>
                <dd className="text-right">
                  {quiz.quizType === "course"
                    ? "Eligible released result"
                    : "Does not count"}
                </dd>
              </div>
            </dl>
            <p className="mt-5 text-base leading-relaxed text-sub">
              Release applies to all completed pending attempts for this quiz, across
              every participant page. Future attempts stay held.
            </p>
          </section>
          <section className={`${panel} p-5`}>
            <h2 className="font-semibold">What students see</h2>
            <p className="mt-3 text-base leading-relaxed text-sub">
              Released scores and, when allowed by quiz settings, their own answers and
              the correct answers. Students can switch between their attempts.
            </p>
          </section>
        </aside>
      </div>
      <AlertDialog
        open={confirm}
        onOpenChange={(value) => {
          if (!release.isPending) setConfirm(value);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Release all {quiz.pending} pending results?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This releases all completed pending attempts for {quiz.title}, including
              students on other pages. Future submissions remain held.{" "}
              {quiz.quizType === "course"
                ? "Eligible Course Quiz scores will update the official record."
                : "Topic Quiz results do not affect CGPA."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={release.isPending}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              className="min-h-11"
              disabled={release.isPending}
              onClick={() => release.mutate()}
            >
              {release.isPending ? "Releasing…" : "Release all results"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
