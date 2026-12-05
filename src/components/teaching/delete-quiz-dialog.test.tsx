import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteQuizDialog } from "./delete-quiz-dialog";
const mocks = vi.hoisted(() => ({ api: vi.fn(), completed: vi.fn() }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.api }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const quiz = {
  id: 5,
  title: "Demo quiz",
  status: "published" as const,
  hasAttempts: true,
};
const impact = {
  title: quiz.title,
  revision: 3,
  removedAt: null,
  students: 4,
  attempts: 8,
  released: 2,
  isTest: false,
  audit: [],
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
      <DeleteQuizDialog
        quiz={quiz}
        onOpenChange={vi.fn()}
        onCompleted={mocks.completed}
      />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.api.mockResolvedValue({ data: impact });
});
afterEach(cleanup);
describe("recoverable removal UI", () => {
  it("shows impact, defaults to score-preserving archive, and requires confirmation", async () => {
    mount();
    await screen.findByText("Students");
    expect(screen.getByRole("tab", { name: "Archive" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("button", { name: "Archive quiz" })).toBeDisabled();
    expect(
      screen.getByText(
        "Questions, answers and submissions are retained. Existing course/weekend quiz copies and their scores stay unchanged.",
      ),
    ).toBeInTheDocument();
  });
  it("removes only after exact title, reason and fresh impact", async () => {
    mount();
    await screen.findByText("Students");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Remove" }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.change(screen.getByLabelText("Reason"), {
      target: { value: "Synthetic test quiz" },
    });
    fireEvent.change(screen.getByLabelText("Type the exact quiz title to confirm"), {
      target: { value: quiz.title },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove quiz" }));
    await waitFor(() => expect(mocks.completed).toHaveBeenCalledWith(false));
    const call = mocks.api.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(call?.[1].body)).toEqual({
      action: "remove",
      title: quiz.title,
      reason: "Synthetic test quiz",
      revision: 3,
    });
  });
  it("offers restore as unpublished and explains test exclusions", async () => {
    mocks.api.mockResolvedValue({
      data: { ...impact, removedAt: "2026-12-05", isTest: true },
    });
    mount();
    await screen.findByRole("button", { name: "Restore quiz" });
    expect(screen.getByText(/Restore this quiz as unpublished/)).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Archive" })).not.toBeInTheDocument();
  });
  it("fails closed when impact cannot be loaded", async () => {
    mocks.api.mockRejectedValue(new Error("Offline"));
    mount();
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Archive quiz" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
