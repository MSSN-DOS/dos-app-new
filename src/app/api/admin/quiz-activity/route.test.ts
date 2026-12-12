import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError, ForbiddenError } from "@/lib/auth/errors";
const mocks = vi.hoisted(() => ({ requireAuth: vi.fn(), list: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/lib/db/quiz-activity", () => ({ listQuizActivity: mocks.list }));
import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue({ userId: 1 });
  mocks.list.mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    summary: { submissions: 0, pending: 0, released: 0 },
  });
});
describe("GET /api/admin/quiz-activity", () => {
  it("requires the admin role before reading any data", async () => {
    mocks.requireAuth.mockRejectedValueOnce(new UnauthorizedError());
    expect(
      (await GET(new Request("http://localhost/api/admin/quiz-activity"))).status,
    ).toBe(401);
    mocks.requireAuth.mockRejectedValueOnce(new ForbiddenError());
    expect(
      (await GET(new Request("http://localhost/api/admin/quiz-activity"))).status,
    ).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("returns paginated published activity with private, uncached responses", async () => {
    const res = await GET(
      new Request(
        "http://localhost/api/admin/quiz-activity?search=PHY&type=topic&status=pending&page=2&pageSize=5",
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.requireAuth).toHaveBeenCalledWith(expect.anything(), ["admin"]);
    expect(mocks.list).toHaveBeenCalledWith({
      search: "PHY",
      type: "topic",
      status: "pending",
      page: 2,
      pageSize: 5,
    });
  });
  it.each(["page=0", "pageSize=1000", "type=essay", "status=other"])(
    "rejects invalid query %s with field details",
    async (query) => {
      const res = await GET(
        new Request(`http://localhost/api/admin/quiz-activity?${query}`),
      );
      expect(res.status).toBe(422);
      expect((await res.json()).error.details.length).toBeGreaterThan(0);
      expect(mocks.list).not.toHaveBeenCalled();
    },
  );
});
