import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
const apiFetch = vi.hoisted(() => vi.fn());
const subjects = vi.hoisted(() => ({
  courses: [
    { id: 9, code: "MME 471", title: "Metal Forming" },
    { id: 10, code: "MME 441", title: "Phase Transformation" },
  ],
  jambSubjects: [{ id: 4, name: "Physics" }],
  isPending: false,
  isError: false,
  refetch: vi.fn(),
}));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch }));
vi.mock("./use-authoring-subjects", () => ({ useAuthoringSubjects: () => subjects }));
import { QuizScopeDialog } from "./quiz-scope-dialog";
const scope = {
  quizType: "topic",
  revision: 3,
  courseId: 9,
  topicId: 2,
  jambSubjectId: null,
  courseLabel: "MME 471 · Metal Forming",
  topicLabel: "Rolling",
};
const onSaved = vi.fn(),
  onOpenChange = vi.fn();
let client: QueryClient;
function view() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <QuizScopeDialog
        open
        onOpenChange={onOpenChange}
        quizId={1}
        revision={7}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  subjects.isError = false;
  subjects.isPending = false;
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (init?.method === "PATCH")
      return { data: { ...scope, revision: 8, courseId: 10, topicId: 12 } };
    if (path.includes("topics?courseId=10"))
      return { data: [{ id: 12, title: "Nucleation", courseId: 10 }] };
    if (path.includes("topics?"))
      return { data: [{ id: 2, title: "Rolling", courseId: 9 }] };
    return { data: scope };
  });
});
describe("draft course scope dialog", () => {
  it("keeps existing academic scope and clears old topic when course changes", async () => {
    view();
    const course = await screen.findByRole("combobox", { name: "Course" });
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Topic" })).toHaveValue("2"),
    );
    fireEvent.change(course, { target: { value: "10" } });
    expect(screen.getByRole("combobox", { name: "Topic" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await screen.findByRole("option", { name: "Nucleation" });
    fireEvent.change(screen.getByRole("combobox", { name: "Topic" }), {
      target: { value: "12" },
    });
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
  it("uses the flushed parent revision and updates cached scope on save", async () => {
    view();
    await screen.findByRole("combobox", { name: "Course" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ revision: 8 })),
    );
    expect(apiFetch).toHaveBeenCalledWith(
      "/teacher/quizzes/1/scope",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          revision: 7,
          courseId: 9,
          topicId: 2,
          jambSubjectId: null,
        }),
      }),
    );
    expect(client.getQueryData(["quiz-scope", 1])).toMatchObject({ revision: 8 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it("keeps dialog and selection when server rejects a stale draft", async () => {
    apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (init?.method === "PATCH")
        throw new Error("This quiz changed in another session.");
      return {
        data: path.includes("topics?")
          ? [{ id: 2, title: "Rolling", courseId: 9 }]
          : scope,
      };
    });
    view();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "changed in another session",
    );
    expect(onSaved).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Course" })).toHaveValue("9");
  });
  it("shows actionable empty topics state", async () => {
    apiFetch.mockImplementation(async (path: string) => ({
      data: path.includes("topics?") ? [] : scope,
    }));
    view();
    expect(await screen.findByText(/No topics are available/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
  it("offers retry when scope cannot load", async () => {
    apiFetch.mockRejectedValue(new Error("Network unavailable"));
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load");
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});
