import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.auth }));
vi.mock("@/lib/db/student-weekly-quizzes", () => ({ studentWeeklyCourses: mocks.list }));
import { GET } from "./route";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: 1, roleName: "student" });
  mocks.list.mockResolvedValue({ open: false, courses: [] });
});
describe("GET weekend course banner", () => {
  it.each([
    [new UnauthorizedError(), 401],
    [new ForbiddenError(), 403],
  ])("enforces auth %s", async (error, status) => {
    mocks.auth.mockRejectedValue(error);
    expect((await GET(new Request("http://localhost/api/quizzes/weekly"))).status).toBe(
      status,
    );
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("returns private weekend state without exposing source answers", async () => {
    const response = await GET(new Request("http://localhost/api/quizzes/weekly"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { open: false, courses: [] } });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
