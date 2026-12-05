import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";
import { jsonRequest } from "@/lib/testing/route-test";
import { DELETE, GET, PATCH } from "./route";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), impact: vi.fn(), change: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ requireAuth: mocks.auth }));
vi.mock("@/lib/db/quiz-removal", () => ({
  quizRemovalImpact: mocks.impact,
  changeQuizRemoval: mocks.change,
}));
const params = { params: Promise.resolve({ id: "5" }) };
const body = { action: "remove", title: "Test", reason: "Testing only", revision: 3 };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ userId: 1 });
  mocks.impact.mockResolvedValue({ students: 3 });
  mocks.change.mockResolvedValue({ action: "remove" });
});
describe("admin recoverable quiz removal", () => {
  it.each([
    [new UnauthorizedError(), 401],
    [new ForbiddenError(), 403],
  ])("protects every method", async (error, status) => {
    for (const handler of [GET, PATCH, DELETE]) {
      mocks.auth.mockRejectedValue(error);
      expect(
        (await handler(jsonRequest("http://localhost/x", "PATCH", body), params)).status,
      ).toBe(status);
    }
    expect(mocks.change).not.toHaveBeenCalled();
  });
  it("returns private impact", async () => {
    const response = await GET(jsonRequest("http://localhost/x"), params);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ data: { students: 3 } });
  });
  it.each(["archive", "remove", "restore"])(
    "applies %s with validated confirmation",
    async (action) => {
      expect(
        (
          await PATCH(
            jsonRequest("http://localhost/x", "PATCH", { ...body, action }),
            params,
          )
        ).status,
      ).toBe(200);
      expect(mocks.change).toHaveBeenCalledWith(5, 1, { ...body, action });
    },
  );
  it("rejects malformed bodies, missing reasons and revisions", async () => {
    for (const value of [
      {},
      { ...body, reason: "" },
      { ...body, revision: -1 },
      { ...body, action: "delete" },
    ]) {
      const response = await PATCH(
        jsonRequest("http://localhost/x", "PATCH", value),
        params,
      );
      expect(response.status).toBe(422);
      expect((await response.json()).error.details).toBeDefined();
    }
    expect(mocks.change).not.toHaveBeenCalled();
  });
  it("reports missing quizzes and stale conflicts", async () => {
    mocks.impact.mockRejectedValue(new QuizAuthoringError(404, "Quiz not found"));
    expect((await GET(jsonRequest("http://localhost/x"), params)).status).toBe(404);
    mocks.change.mockRejectedValue(new QuizAuthoringError(409, "Quiz changed"));
    expect(
      (await PATCH(jsonRequest("http://localhost/x", "PATCH", body), params)).status,
    ).toBe(409);
  });
  it("blocks old permanent-delete clients even without attempts", async () => {
    const response = await DELETE(jsonRequest("http://localhost/x", "DELETE"), params);
    expect(response.status).toBe(409);
    expect(mocks.change).not.toHaveBeenCalled();
  });
  it("rejects invalid identifiers", async () => {
    expect(
      (
        await GET(jsonRequest("http://localhost/x"), {
          params: Promise.resolve({ id: "0" }),
        })
      ).status,
    ).toBe(400);
  });
});
