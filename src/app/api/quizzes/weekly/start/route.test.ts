import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), start: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.auth }));
vi.mock("@/lib/db/student-weekly-quizzes", () => ({
  startStudentWeeklyCourse: mocks.start,
}));
import { POST } from "./route";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { jsonRequest } from "@/lib/testing/route-test";
const request = (body: unknown) =>
  jsonRequest("http://localhost/api/quizzes/weekly/start", "POST", body);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: 1, roleName: "student" });
  mocks.start.mockResolvedValue({ quizId: 77 });
});
describe("POST on-demand course start", () => {
  it.each([
    [new UnauthorizedError(), 401],
    [new ForbiddenError(), 403],
  ])("enforces auth %s", async (error, status) => {
    mocks.auth.mockRejectedValue(error);
    expect((await POST(request({ courseId: 2 }))).status).toBe(status);
    expect(mocks.start).not.toHaveBeenCalled();
  });
  it("validates course IDs before any generation", async () => {
    const response = await POST(request({ courseId: -1 }));
    expect(response.status).toBe(422);
    expect((await response.json()).error.details).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });
  it("returns only the shared quiz identity and forbids caching", async () => {
    const response = await POST(request({ courseId: 2 }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { quizId: 77 } });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.auth).toHaveBeenCalledWith(expect.any(Request), ["student"]);
  });
  it.each([403, 409, 404])("preserves service status %s", async (status) => {
    mocks.start.mockRejectedValue(new QuizAuthoringError(status, "Unavailable"));
    expect((await POST(request({ courseId: 2 }))).status).toBe(status);
  });
});
