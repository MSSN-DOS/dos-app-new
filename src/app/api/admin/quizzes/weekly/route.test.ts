import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { jsonRequest } from "@/lib/testing/route-test";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), read: vi.fn(), run: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.auth }));
vi.mock("@/lib/db/weekly-quizzes", () => ({
  readWeeklyReadiness: mocks.read,
  runWeeklyQuizzes: mocks.run,
}));
import { GET, POST } from "./route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: 1, role: "admin" });
  mocks.read.mockResolvedValue({
    weekStart: "2026-11-28",
    data: [],
    meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
  });
  mocks.run.mockResolvedValue({ weekStart: "2026-11-28", results: [] });
});
describe("admin weekly course quiz readiness", () => {
  it.each([GET, POST])("requires authentication", async (handler) => {
    mocks.auth.mockRejectedValue(new UnauthorizedError());
    expect((await handler(jsonRequest("http://localhost/x", "POST", {}))).status).toBe(
      401,
    );
  });
  it.each([GET, POST])("requires admin role", async (handler) => {
    mocks.auth.mockRejectedValue(new ForbiddenError());
    expect((await handler(jsonRequest("http://localhost/x", "POST", {}))).status).toBe(
      403,
    );
  });
  it("returns bounded requested readiness page", async () => {
    const response = await GET(jsonRequest("http://localhost/x?page=2&pageSize=10"));
    expect(response.status).toBe(200);
    expect(mocks.auth).toHaveBeenCalledWith(expect.any(Request), ["admin"]);
    expect(mocks.read).toHaveBeenCalledWith(2, 10);
  });
  it("rejects invalid pagination", async () => {
    const response = await GET(jsonRequest("http://localhost/x?pageSize=10000"));
    expect(response.status).toBe(422);
    expect((await response.json()).error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "pageSize" })]),
    );
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("runs all eligible courses or a requested course", async () => {
    expect((await POST(jsonRequest("http://localhost/x", "POST", {}))).status).toBe(200);
    expect(mocks.run).toHaveBeenLastCalledWith(undefined);
    expect(
      (await POST(jsonRequest("http://localhost/x", "POST", { courseId: 5 }))).status,
    ).toBe(200);
    expect(mocks.run).toHaveBeenLastCalledWith(5);
  });
  it.each([{ courseId: -1 }, { courseId: "5" }, null])(
    "rejects invalid run body %j",
    async (body) => {
      const response = await POST(jsonRequest("http://localhost/x", "POST", body));
      expect(response.status).toBe(422);
      expect(mocks.run).not.toHaveBeenCalled();
    },
  );
  it("maps database uniqueness conflicts", async () => {
    mocks.run.mockRejectedValue({ code: "23505" });
    expect((await POST(jsonRequest("http://localhost/x", "POST", {}))).status).toBe(409);
  });
  it("preserves actionable configuration conflicts", async () => {
    mocks.run.mockRejectedValue(
      new QuizAuthoringError(409, "No active administrator is configured"),
    );
    const response = await POST(jsonRequest("http://localhost/x", "POST", {}));
    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toContain("administrator");
  });
});
