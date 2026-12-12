import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
const { apiFetch, push } = vi.hoisted(() => ({ apiFetch: vi.fn(), push: vi.fn() }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "9", attemptId: "71" }),
  useRouter: () => ({ push }),
}));
vi.mock("@/components/teaching/quiz-attempt-view", () => ({
  QuizReview: () => <div>Review content</div>,
}));
// The tested behavior is the portal's routing and paging, not Radix's implementation.
vi.mock("@/components/ui/select", () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string;
    onValueChange: (value: string) => void;
    children: React.ReactNode;
  }) => (
    <select
      aria-label="Switch attempt"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
    >
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));
import Page from "./page";
function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Page />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  apiFetch.mockResolvedValue({
    data: [
      {
        id: 71,
        quizId: 9,
        attemptNumber: 1,
        scoreStatus: "released",
        score: 80,
        bestScore: 80,
      },
      { id: 72, quizId: 9, attemptNumber: 2, scoreStatus: "held" },
    ],
    meta: { page: 1, totalPages: 2 },
  });
});
it("labels released and pending attempts and routes to the selected attempt", async () => {
  mount();
  expect(
    await screen.findByRole("option", { name: "Attempt 1 · Released · Best released" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("option", { name: "Attempt 2 · Awaiting release" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Switch attempt"), { target: { value: "72" } });
  expect(push).toHaveBeenCalledWith("/quizzes/9/review/72");
  expect(apiFetch).toHaveBeenCalledWith("/me/attempts?quizId=9&page=1&pageSize=20");
});
it("loads older attempts rather than silently truncating the available choices", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Older attempts" }));
  await waitFor(() =>
    expect(apiFetch).toHaveBeenCalledWith("/me/attempts?quizId=9&page=2&pageSize=20"),
  );
});
it("offers retry when attempt choices fail without hiding the current review", async () => {
  apiFetch.mockRejectedValue(new Error("Offline"));
  mount();
  expect(
    await screen.findByRole("button", { name: "Retry attempts" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Review content")).toBeInTheDocument();
});
