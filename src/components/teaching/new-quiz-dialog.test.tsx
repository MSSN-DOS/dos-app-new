import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NewQuizForm } from "./new-quiz-dialog";

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  push: vi.fn(),
  refetchSubjects: vi.fn(),
  subjects: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/components/teaching/use-authoring-subjects", () => ({
  useAuthoringSubjects: () => mocks.subjects(),
}));

vi.mock("@/lib/auth/client-fetch", async (original) => ({
  ...(await original<typeof import("@/lib/auth/client-fetch")>()),
  apiFetch: mocks.apiFetch,
}));

vi.mock("@/lib/quizzes/saturday", async (original) => ({
  ...(await original<typeof import("@/lib/quizzes/saturday")>()),
  nextSaturday: () => "2026-11-21",
}));

vi.mock("sonner", () => ({
  toast: {
    error: mocks.toastError,
    success: mocks.toastSuccess,
  },
}));

function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <NewQuizForm basePath="/admin/quizzes" onDone={vi.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  HTMLElement.prototype.scrollIntoView = vi.fn();
  mocks.subjects.mockReturnValue({
    courses: [{ id: 10, code: "MAT 101", title: "General Mathematics" }],
    jambSubjects: [{ id: 20, name: "Mathematics" }],
    isPending: false,
    isError: false,
    refetch: mocks.refetchSubjects,
  });
  mocks.apiFetch.mockResolvedValue({ id: 41 });
});

describe("new quiz setup", () => {
  it("starts on Topic Quiz with the course track", () => {
    mount();

    expect(screen.getByRole("radio", { name: /Topic/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.queryByRole("radio", { name: /Aspirants/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Week starts")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Course" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create & continue/ })).toBeDisabled();
  });

  it("never leaves Topic Quiz in the impossible JAMB track", () => {
    mount();

    fireEvent.click(screen.getByRole("radio", { name: /^Course/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Aspirants/ }));
    expect(screen.getByRole("combobox", { name: "JAMB subject" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Topic/ }));

    expect(screen.queryByRole("radio", { name: /Aspirants/ })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Course" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Course" })).toBeInTheDocument();
  });

  it("supports arrow-key navigation in segmented choices", () => {
    mount();

    fireEvent.keyDown(screen.getByRole("radio", { name: /Topic/ }), {
      key: "ArrowLeft",
    });

    expect(screen.getByRole("radio", { name: /Course/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("creates the draft with the selected DOS academic scope", async () => {
    mount();
    fireEvent.click(screen.getByRole("radio", { name: /^Course/ }));

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "MAT 101 · Week 4" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Course" }));
    fireEvent.click(
      screen.getByRole("option", { name: "MAT 101 — General Mathematics" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Create & continue/ }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/admin/quizzes/41"));
    const createCall = mocks.apiFetch.mock.calls.find(
      ([url]) => url === "/teacher/quizzes",
    );
    expect(createCall).toBeDefined();
    expect(JSON.parse(createCall?.[1]?.body as string)).toEqual({
      isTest: false,
      title: "MAT 101 · Week 4",
      quizType: "course",
      courseId: 10,
      jambSubjectId: null,
      topicId: null,
      weekStart: "2026-11-21",
    });
  });

  it("creates a Topic Quiz with the selected course and topic", async () => {
    mocks.apiFetch.mockImplementation((url: string) =>
      Promise.resolve(
        url.startsWith("/teacher/topics")
          ? { data: [{ id: 31, title: "Algebra", courseId: 10 }] }
          : { id: 41 },
      ),
    );
    mount();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Algebra practice" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Course" }));
    fireEvent.click(
      screen.getByRole("option", { name: "MAT 101 — General Mathematics" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Topic" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Topic" }));
    fireEvent.click(screen.getByRole("option", { name: "Algebra" }));
    fireEvent.click(screen.getByRole("button", { name: /Create & continue/ }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/admin/quizzes/41"));
    const call = mocks.apiFetch.mock.calls.find(([url]) => url === "/teacher/quizzes");
    expect(JSON.parse(call?.[1]?.body as string)).toMatchObject({
      quizType: "topic",
      courseId: 10,
      topicId: 31,
      jambSubjectId: null,
      weekStart: null,
    });
  });

  it("offers an explicit retry when the academic catalogue fails", () => {
    mocks.subjects.mockReturnValue({
      courses: [],
      jambSubjects: [],
      isPending: false,
      isError: true,
      refetch: mocks.refetchSubjects,
    });
    mount();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The academic catalogue could not be loaded.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetchSubjects).toHaveBeenCalledOnce();
  });
});

describe("create a topic from quiz setup", () => {
  it("allows the first topic in a course and selects it for the quiz", async () => {
    mocks.apiFetch.mockImplementation((url: string, init?: { method?: string }) =>
      Promise.resolve(
        url === "/teacher/topics" && init?.method === "POST"
          ? { id: 32, title: "Vectors", courseId: 10 }
          : url.startsWith("/teacher/topics")
            ? { data: [] }
            : { id: 41 },
      ),
    );
    mount();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Vector practice" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Course" }));
    fireEvent.click(
      screen.getByRole("option", { name: "MAT 101 — General Mathematics" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Topic" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Topic" }));
    fireEvent.click(screen.getByRole("option", { name: /New Topic/ }));
    expect(screen.getByRole("button", { name: "Create topic" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("New topic title"), {
      target: { value: " Vectors " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create topic" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("New topic title")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Topic" })).toHaveTextContent(
        "Vectors",
      ),
    );
    const topicCall = mocks.apiFetch.mock.calls.find(
      ([url, init]) => url === "/teacher/topics" && init?.method === "POST",
    );
    expect(JSON.parse(topicCall?.[1].body)).toEqual({ courseId: 10, title: "Vectors" });
    fireEvent.click(screen.getByRole("button", { name: /Create & continue/ }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/admin/quizzes/41"));
    const quizCall = mocks.apiFetch.mock.calls.find(
      ([url]) => url === "/teacher/quizzes",
    );
    expect(JSON.parse(quizCall?.[1].body)).toMatchObject({ courseId: 10, topicId: 32 });
  });
  it("keeps the quiz draft and topic title when creation fails", async () => {
    mocks.apiFetch.mockImplementation((url: string, init?: { method?: string }) =>
      url === "/teacher/topics" && init?.method === "POST"
        ? Promise.reject(new Error("A topic with this title already exists"))
        : Promise.resolve({ data: [] }),
    );
    mount();
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Keep my draft" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Course" }));
    fireEvent.click(
      screen.getByRole("option", { name: "MAT 101 — General Mathematics" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Topic" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Topic" }));
    fireEvent.click(screen.getByRole("option", { name: /New Topic/ }));
    fireEvent.change(screen.getByLabelText("New topic title"), {
      target: { value: "Vectors" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create topic" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A topic with this title already exists",
    );
    expect(screen.getByLabelText("Title")).toHaveValue("Keep my draft");
    expect(screen.getByLabelText("New topic title")).toHaveValue("Vectors");
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
