import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.apiFetch }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/components/admin/course-quiz-readiness", () => ({
  CourseQuizReadiness: () => <div>Weekend readiness table</div>,
}));
vi.mock("@/components/teaching/quiz-preview-action", () => ({
  QuizPreviewAction: () => <button>View quiz</button>,
}));
import { QuizActivity as Page } from "./quiz-activity";
const quiz = {
  id: 48,
  title: "Kinematics",
  quizType: "topic",
  author: "Teacher A",
  publishedAt: "2026-12-01T10:00:00Z",
  courseCode: "PHY 101",
  subjectName: null,
  status: "published",
  removedAt: null,
  isTest: false,
  excludedFromScoring: false,
  students: 1,
  submissions: 2,
  pending: 2,
  released: 0,
  ungraded: 0,
};
let row: typeof quiz;
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <Page />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  row = { ...quiz };
  mocks.apiFetch.mockImplementation(
    async (path: string, options?: { method?: string }) => {
      if (options?.method === "POST") {
        row = { ...row, pending: 0, released: 2 };
        return { data: { releasedCount: 2, recomputed: [] } };
      }
      if (path.startsWith("/admin/quiz-activity/48"))
        return {
          data: {
            quiz: row,
            participants: [
              {
                userId: 7,
                fullName: "Student A",
                identifier: "24/30GN001",
                attempts: [
                  {
                    id: 1,
                    number: 1,
                    score: "40",
                    submittedAt: "2026-12-01T10:00:00Z",
                    releasedAt: null,
                  },
                  {
                    id: 2,
                    number: 2,
                    score: "80",
                    submittedAt: "2026-12-02T10:00:00Z",
                    releasedAt: null,
                  },
                ],
              },
            ],
            history: [],
            historyAvailable: false,
          },
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        };
      return {
        data: [row],
        meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        summary: {
          submissions: row.submissions,
          pending: row.pending,
          released: row.released,
        },
      };
    },
  );
});
describe("Admin Quiz Activity", () => {
  it("opens quiz activity, expands attempts and confirms one general release", async () => {
    mount();
    fireEvent.click((await screen.findAllByRole("button", { name: "Kinematics" }))[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Student A/ }));
    expect(screen.getByText("Attempt 1")).toBeInTheDocument();
    expect(screen.getByText("Attempt 2")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Release all results" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Release all 2 pending results?"),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Release all results" }));
    await waitFor(() =>
      expect(mocks.apiFetch).toHaveBeenCalledWith("/admin/scores/release", {
        method: "POST",
        body: JSON.stringify({ quizId: 48 }),
      }),
    );
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
  });
  it("keeps ungraded essay attempts blocked", async () => {
    row = { ...row, ungraded: 1 };
    mount();
    fireEvent.click((await screen.findAllByRole("button", { name: "Kinematics" }))[0]);
    expect(
      await screen.findByRole("button", { name: "Release all results" }),
    ).toBeDisabled();
    expect(screen.getByText(/Finish grading before releasing/)).toBeInTheDocument();
  });
  it("preserves the existing readiness screen as a tab", async () => {
    mount();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Weekend readiness" }), {
      button: 0,
      ctrlKey: false,
    });
    expect(await screen.findByText("Weekend readiness table")).toBeInTheDocument();
  });
});
