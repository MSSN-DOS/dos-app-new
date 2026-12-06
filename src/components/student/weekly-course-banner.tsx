"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/auth/client-fetch";
import { weeklyQuizWindow } from "@/lib/quizzes/weekly";
import { resolveCourseQuizWindow } from "@/lib/quizzes/window";
import type { StudentWeeklyCoursesResponse } from "@/lib/validation/student-weekly-quizzes";

export function WeeklyCourseBanner() {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  const quizWindow = weeklyQuizWindow(now);
  const boundary = (
    quizWindow.due
      ? resolveCourseQuizWindow(quizWindow.weekStart).closesAt
      : quizWindow.sourceEnd
  ).getTime();
  useEffect(() => {
    const timer = globalThis.setTimeout(
      () => setNow(new Date()),
      Math.max(1, boundary - Date.now() + 25),
    );
    return () => globalThis.clearTimeout(timer);
  }, [boundary]);
  const query = useQuery({
    queryKey: ["student", "weekly-courses", quizWindow.weekStart],
    queryFn: () => apiFetch<StudentWeeklyCoursesResponse>("/quizzes/weekly"),
    enabled: quizWindow.due,
    refetchOnWindowFocus: true,
  });
  const start = useMutation({
    mutationFn: (courseId: number) =>
      apiFetch<{ data: { quizId: number } }>("/quizzes/weekly/start", {
        method: "POST",
        body: JSON.stringify({ courseId }),
      }),
    onSuccess: (response) => router.push(`/quizzes/${response.data.quizId}/attempt`),
  });
  if (!quizWindow.due || query.data?.data.open === false) return null;
  if (query.isPending)
    return (
      <p
        role="status"
        className="rounded-xl border border-line bg-panel p-4 text-base text-sub"
      >
        Checking weekend Course Quizzes…
      </p>
    );
  if (query.isError)
    return (
      <section className="rounded-xl border border-line bg-panel p-4">
        <p role="alert" className="text-base text-ruby">
          Could not check weekend quizzes.
        </p>
        <Button
          variant="outline"
          className="mt-3 min-h-11"
          onClick={() => void query.refetch()}
        >
          Retry
        </Button>
      </section>
    );
  const courses = query.data?.data.courses ?? [];
  if (!courses.length) return null;
  return (
    <section
      aria-label="Weekend Course Quizzes"
      className="space-y-4 rounded-2xl border border-brand/30 bg-panel p-4 sm:p-5"
    >
      <div>
        <h2 className="text-lg font-semibold text-ink">Weekend Course Quizzes</h2>
        <p className="mt-1 text-base text-sub">
          Available Saturday and Sunday. Start to receive your random question selection.
        </p>
      </div>
      <ul className="space-y-3">
        {courses.map((course) => (
          <li
            key={course.id}
            className="flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="break-words text-base font-semibold text-ink">
                {course.code}
              </p>
              <p className="break-words text-base text-sub">{course.title}</p>
            </div>
            <Button
              className="min-h-11 shrink-0 text-base"
              disabled={
                start.isPending ||
                course.state === "completed" ||
                course.state === "unavailable"
              }
              onClick={() => start.mutate(course.id)}
            >
              {start.isPending && start.variables === course.id ? (
                <>
                  <Spinner />
                  Preparing quiz…
                </>
              ) : course.state === "completed" ? (
                "Completed"
              ) : course.state === "unavailable" ? (
                "Unavailable"
              ) : course.state === "resume" ? (
                "Continue Course Quiz"
              ) : (
                "Start Course Quiz"
              )}
            </Button>
          </li>
        ))}
      </ul>
      {start.isError && (
        <p role="alert" className="text-base text-ruby">
          {start.error.message}
        </p>
      )}
    </section>
  );
}
