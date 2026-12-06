import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CourseQuizReadiness } from "./course-quiz-readiness";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), success: vi.fn() }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.apiFetch }));
vi.mock("sonner", () => ({ toast: { success: mocks.success } }));
const baseRow = {
  courseId: 1,
  courseCode: "MME 471",
  courseTitle: "Metal Forming",
  status: "manual",
  quizId: 9,
  questionCount: 30,
  poolSize: 40,
  currentWeekCount: 35,
  sourceQuizCount: 2,
  draftQuizCount: 0,
  message: null,
};
const response = {
  weekStart: "2026-11-28",
  data: [baseRow],
  meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
};
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <CourseQuizReadiness />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.apiFetch.mockResolvedValue(response);
});
describe("course quiz readiness", () => {
  it("shows actual weekly course status, source counts and quiz links", async () => {
    mount();
    await screen.findAllByText("MME 471");
    expect(screen.getByText(/Week of 2026-11-28/)).toHaveTextContent("1 eligible course");
    expect(screen.getAllByText("Published")).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "View quiz" })[0]).toHaveAttribute(
      "href",
      "/admin/quizzes/9",
    );
    expect(screen.getByText("40 eligible · 2 source quizzes")).toBeInTheDocument();
  });
  it("flags older questions, missing sources and unpublished draft-only courses", async () => {
    mocks.apiFetch.mockResolvedValue({
      ...response,
      data: [
        {
          ...baseRow,
          status: "fallback",
          message: "Older published questions supplement this week's pool.",
        },
        {
          ...baseRow,
          courseId: 2,
          status: "missing",
          quizId: null,
          questionCount: 0,
          message: "No eligible source questions.",
        },
        { ...baseRow, courseId: 3, status: "pending", quizId: null, draftQuizCount: 1 },
      ],
    });
    mount();
    await screen.findAllByText("Older questions used");
    expect(screen.getAllByText("No questions")).toHaveLength(2);
    expect(screen.getAllByText("Draft only")).toHaveLength(2);
    expect(screen.getAllByText("No eligible source questions.")).toHaveLength(2);
  });
  it("checks one course without publishing or releasing scores in the client", async () => {
    mocks.apiFetch.mockResolvedValue({
      ...response,
      data: [{ ...baseRow, status: "missing", quizId: null }],
    });
    mount();
    const buttons = await screen.findAllByRole("button", {
      name: "Check generation for MME 471",
    });
    fireEvent.click(buttons[0]);
    await waitFor(() =>
      expect(mocks.apiFetch).toHaveBeenCalledWith("/admin/quizzes/weekly", {
        method: "POST",
        body: '{"courseId":1}',
      }),
    );
    expect(
      mocks.apiFetch.mock.calls.every(([url]) => !url.includes("scores/release")),
    ).toBe(true);
  });
  it("shows generation failure inline and permits retry", async () => {
    mocks.apiFetch.mockImplementation((_url: string, options?: RequestInit) =>
      options?.method === "POST"
        ? Promise.reject(new Error("Generation unavailable"))
        : Promise.resolve(response),
    );
    mount();
    await screen.findAllByText("MME 471");
    fireEvent.click(screen.getByRole("button", { name: "Check generation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Generation unavailable");
    expect(screen.getByRole("button", { name: "Check generation" })).toBeEnabled();
  });
  it("handles an empty eligible-course catalogue explicitly", async () => {
    mocks.apiFetch.mockResolvedValue({
      ...response,
      data: [],
      meta: { ...response.meta, total: 0 },
    });
    mount();
    expect(
      await screen.findByText(
        "No courses are eligible in the current academic session and semester.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check generation" })).toBeDisabled();
  });
  it("requests subsequent course pages", async () => {
    mocks.apiFetch.mockResolvedValue({
      ...response,
      meta: { ...response.meta, total: 15, totalPages: 2 },
    });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Next course page" }));
    await waitFor(() =>
      expect(mocks.apiFetch).toHaveBeenCalledWith(
        "/admin/quizzes/weekly?page=2&pageSize=10",
      ),
    );
  });
  it("offers a status retry when loading fails", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new Error("Offline"));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Course quiz status could not be loaded.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry status" }));
    await screen.findAllByText("MME 471");
  });
});
