import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Config, DriveStep } from "driver.js";
const mocks = vi.hoisted(() => ({
  driver: vi.fn(),
  fetch: vi.fn(),
  user: { id: 7, role: "student" },
}));
vi.mock("driver.js", () => ({ driver: mocks.driver }));
vi.mock("@/lib/auth/client-fetch", () => ({ apiFetch: mocks.fetch }));
vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ user: mocks.user }),
}));
import { OneTimeTour } from "./one-time-tour";
let configs: Config[];
let destroys: ReturnType<typeof vi.fn>[];
const steps: DriveStep[] = [
  { element: ".optional", popover: { title: "Read this", description: "Help" } },
];
function mount(key = "student.dashboard.v2", autoStart = true, strict = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const ui = (
    <QueryClientProvider client={client}>
      <OneTimeTour
        key={key}
        tourKey={key}
        steps={steps}
        delayMs={0}
        autoStart={autoStart}
      />
    </QueryClientProvider>
  );
  return render(strict ? <StrictMode>{ui}</StrictMode> : ui);
}
function close(config = configs.at(-1)!) {
  config.onDestroyed?.(
    undefined,
    {},
    {} as Parameters<NonNullable<Config["onDestroyed"]>>[2],
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  configs = [];
  destroys = [];
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
  mocks.fetch.mockImplementation((_path: string, options?: { method?: string }) =>
    Promise.resolve({ data: { seen: options?.method === "POST" } }),
  );
  mocks.driver.mockImplementation((config: Config) => {
    configs.push(config);
    const destroy = vi.fn(() => close(config));
    destroys.push(destroy);
    return { drive: vi.fn(), destroy };
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("page guide lifecycle", () => {
  it("launches with missing optional anchors and preserves the explanation", async () => {
    mount();
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
    expect(configs[0].steps?.[0]).toEqual({ popover: steps[0].popover });
    expect(configs[0].disableActiveInteraction).toBe(true);
  });
  it("lets a returning user reopen a seen guide", async () => {
    mocks.fetch.mockResolvedValue({ data: { seen: true } });
    mount();
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    expect(mocks.driver).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
    close();
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(
        "/tours",
        expect.objectContaining({
          body: JSON.stringify({ tourKey: "student.dashboard.v2" }),
        }),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(2));
  });
  it("never auto-opens a guide during an attempt; explicit help still works", async () => {
    mount("student.attempt.v2", false);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.driver).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
  });
  it("cleans up on navigation without marking an interrupted guide seen", async () => {
    const view = mount();
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
    view.unmount();
    expect(destroys[0]).toHaveBeenCalled();
    expect(
      mocks.fetch.mock.calls.filter((call) => call[1]?.method === "POST"),
    ).toHaveLength(0);
    mount("student.history.v2");
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(2));
    close();
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(
        "/tours",
        expect.objectContaining({
          body: JSON.stringify({ tourKey: "student.history.v2" }),
        }),
      ),
    );
  });
  it("is safe in Strict Mode and does not dismiss the first launch accidentally", async () => {
    mount("student.resources.v2", true, true);
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
    expect(
      mocks.fetch.mock.calls.filter((call) => call[1]?.method === "POST"),
    ).toHaveLength(0);
  });
  it("does not cover an open dialog and can be retried after closing it", async () => {
    vi.useFakeTimers();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("data-state", "open");
    document.body.appendChild(dialog);
    mount("student.attempt.v2", false);
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.driver).not.toHaveBeenCalled();
    dialog.remove();
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.driver).toHaveBeenCalledTimes(1);
  });
  it("keeps manual help available when completion lookup fails", async () => {
    mocks.fetch.mockRejectedValue(new Error("Offline"));
    mount();
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Open page guide" }));
    await waitFor(() => expect(mocks.driver).toHaveBeenCalledTimes(1));
  });
});
