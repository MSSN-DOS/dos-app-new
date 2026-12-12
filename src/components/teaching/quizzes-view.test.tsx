import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuizzesView } from "./quizzes-view";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), push: vi.fn(), subjects: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.apiFetch }));
vi.mock("./use-authoring-subjects", () => ({
  useAuthoringSubjects: () => mocks.subjects(),
}));
vi.mock("./quiz-preview-action", () => ({
  QuizPreviewAction: ({ id }: { id: number }) => <button>View {id}</button>,
}));
vi.mock("./new-quiz-dialog", () => ({
  NewQuizDialog: ({ open }: { open: boolean }) =>
    open ? <div role="dialog">Create quiz</div> : null,
}));
vi.mock("./delete-quiz-dialog", () => ({
  DeleteQuizDialog: ({ quiz }: { quiz: { title: string } | null }) =>
    quiz ? <div role="dialog">Delete {quiz.title}</div> : null,
}));

function mount(basePath = "/admin/quizzes", initialTab: "all" | "activity" = "all") {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <QuizzesView basePath={basePath} initialTab={initialTab} />
    </QueryClientProvider>,
  );
}
const quiz = {
  id: 11,
  title: "Algebra practice",
  quizType: "topic",
  courseId: 10,
  jambSubjectId: null,
  topicId: 31,
  weekStart: null,
  questionCount: 12,
  status: "draft",
  hasAttempts: false,
  courseCode: "MAT 101",
  subjectName: null,
};
const result = { data: [quiz], meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 } };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.subjects.mockReturnValue({
    courses: [{ id: 10, code: "MAT 101" }],
    isError: false,
    refetch: vi.fn(),
  });
  mocks.apiFetch.mockResolvedValue(result);
});
describe("quiz management", () => {
  it("opens Quiz Activity inside the admin quizzes tab and returns to the catalogue", async () => {
    mocks.apiFetch.mockImplementation(async (path: string) =>
      path.startsWith("/admin/quiz-activity")
        ? {
            data: [],
            meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
            summary: { submissions: 0, pending: 0, released: 0 },
          }
        : result,
    );
    mount();
    await screen.findAllByText("Algebra practice");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Quiz Activity" }), {
      button: 0,
      ctrlKey: false,
    });
    expect(await screen.findByText("No matching quiz activity")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Quizzes" })).toBeInTheDocument();
    expect(
      screen.queryByRole("searchbox", { name: "Search quizzes" }),
    ).not.toBeInTheDocument();
    expect(window.location.search).toBe("?tab=activity");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^All$/ }), {
      button: 0,
      ctrlKey: false,
    });
    await screen.findAllByText("Algebra practice");
  });
  it("preserves an Activity deep link and does not fetch the quiz catalogue", async () => {
    mocks.apiFetch.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
      summary: { submissions: 0, pending: 0, released: 0 },
    });
    mount("/admin/quizzes", "activity");
    expect(await screen.findByText("No matching quiz activity")).toBeInTheDocument();
    expect(
      mocks.apiFetch.mock.calls.every(([path]) =>
        path.startsWith("/admin/quiz-activity"),
      ),
    ).toBe(true);
  });
  it("opens the builder and preserves preview and deletion actions", async () => {
    mount();
    await screen.findAllByText("Algebra practice");
    fireEvent.click(screen.getAllByRole("button", { name: "Open Algebra practice" })[0]);
    expect(mocks.push).toHaveBeenCalledWith("/admin/quizzes/11");
    expect(screen.getAllByRole("button", { name: "View 11" })).toHaveLength(2);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Manage removal of Algebra practice" })[0],
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Delete Algebra practice");
  });
  it("combines server search with the Drafts filter", async () => {
    mount();
    await screen.findAllByText("Algebra practice");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search quizzes" }), {
      target: { value: "  Algebra  " },
    });
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() =>
      expect(mocks.apiFetch).toHaveBeenLastCalledWith(
        expect.stringContaining("search=Algebra"),
      ),
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Drafts" }), {
      button: 0,
      ctrlKey: false,
    });
    await waitFor(() =>
      expect(mocks.apiFetch).toHaveBeenLastCalledWith(
        expect.stringContaining("status=draft"),
      ),
    );
    expect(mocks.apiFetch.mock.lastCall?.[0]).toContain("search=Algebra");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.getByRole("searchbox")).toHaveValue(""));
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
  it("shows a useful empty state with a create action", async () => {
    mocks.apiFetch.mockResolvedValue({
      data: [],
      meta: { page: 1, total: 0, totalPages: 0 },
    });
    mount();
    expect(
      await screen.findByRole("heading", { name: "Your first quiz starts here" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "New quiz" })[1]);
    expect(screen.getByRole("dialog")).toHaveTextContent("Create quiz");
  });
  it("keeps delete and archive actions unavailable to teachers", async () => {
    mount("/teacher/quizzes", "activity");
    expect(screen.queryByRole("tab", { name: "Quiz Activity" })).not.toBeInTheDocument();
    await screen.findAllByText("Algebra practice");
    expect(
      screen.queryByRole("button", { name: /Delete Algebra practice/ }),
    ).not.toBeInTheDocument();
  });
  it("provides an explicit retry on a failed list request", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new Error("Connection interrupted"));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection interrupted");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findAllByText("Algebra practice");
  });
});
