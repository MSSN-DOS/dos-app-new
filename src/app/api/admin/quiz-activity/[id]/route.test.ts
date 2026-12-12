import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError, ForbiddenError } from "@/lib/auth/errors";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
const mocks = vi.hoisted(() => ({ requireAuth: vi.fn(), detail: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/lib/db/quiz-activity", () => ({ getQuizActivity: mocks.detail }));
import { GET } from "./route";
const params = (id = "48") => ({ params: Promise.resolve({ id }) });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue({ userId: 1 });
  mocks.detail.mockResolvedValue({
    data: { quiz: { id: 48 }, participants: [], history: [] },
    meta: { page: 1, pageSize: 10, total: 0 },
  });
});
describe("GET /api/admin/quiz-activity/[id]", () => {
  it("requires admin access", async () => {
    mocks.requireAuth.mockRejectedValueOnce(new UnauthorizedError());
    expect((await GET(new Request("http://localhost/x"), params())).status).toBe(401);
    mocks.requireAuth.mockRejectedValueOnce(new ForbiddenError());
    expect((await GET(new Request("http://localhost/x"), params())).status).toBe(403);
    expect(mocks.detail).not.toHaveBeenCalled();
  });
  it("returns participant pagination and recorded history", async () => {
    const res = await GET(new Request("http://localhost/x?page=3&pageSize=5"), params());
    expect(res.status).toBe(200);
    expect(mocks.detail).toHaveBeenCalledWith(48, 3, 5);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("reports missing quizzes", async () => {
    mocks.detail.mockRejectedValueOnce(new QuizAuthoringError(404, "Quiz not found"));
    expect((await GET(new Request("http://localhost/x"), params())).status).toBe(404);
  });
  it("rejects invalid pagination with field details", async () => {
    const res = await GET(new Request("http://localhost/x?page=-1"), params());
    expect(res.status).toBe(422);
    expect((await res.json()).error.details[0].field).toBe("page");
    expect(mocks.detail).not.toHaveBeenCalled();
  });
  it("rejects invalid ids", async () => {
    expect((await GET(new Request("http://localhost/x"), params("invalid"))).status).toBe(
      400,
    );
    expect(mocks.detail).not.toHaveBeenCalled();
  });
});
