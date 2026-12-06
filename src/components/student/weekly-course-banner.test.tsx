import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), push: vi.fn() }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.fetch }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
import { WeeklyCourseBanner } from "./weekly-course-banner";
function setClock(value: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(value));
}
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WeeklyCourseBanner />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetch.mockResolvedValue({
    data: {
      open: true,
      courses: [{ id: 2, code: "MME471", title: "Metal Forming", state: "start" }],
    },
  });
  setClock("2026-12-05T12:00:00Z");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe("weekend banner", () => {
  it("hides on Friday WAT without fetching", () => {
    setClock("2026-12-04T22:59:00Z");
    const view = setup();
    expect(view.container.textContent).toBe("");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("starts via POST and navigates to the shared quiz attempt", async () => {
    mocks.fetch
      .mockResolvedValueOnce({
        data: {
          open: true,
          courses: [{ id: 2, code: "MME471", title: "Metal Forming", state: "start" }],
        },
      })
      .mockResolvedValueOnce({ data: { quizId: 77 } });
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Start Course Quiz" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/quizzes/77/attempt"));
    expect(mocks.fetch).toHaveBeenLastCalledWith(
      "/quizzes/weekly/start",
      expect.objectContaining({ method: "POST" }),
    );
  });
  it("renders completed courses without a start action", async () => {
    mocks.fetch.mockResolvedValue({
      data: {
        open: true,
        courses: [{ id: 2, code: "MME471", title: "Metal Forming", state: "completed" }],
      },
    });
    setup();
    expect(
      (await screen.findByRole("button", { name: "Completed" })).hasAttribute("disabled"),
    ).toBe(true);
  });
});
