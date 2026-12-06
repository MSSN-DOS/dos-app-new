import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const run = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/weekly-quizzes", () => ({ readWeeklyReadiness: run }));
import { GET } from "./route";
const secret = "scheduler-test-secret-not-a-real-credential";
function request(value?: string) {
  return new Request("http://localhost/api/cron/weekly-quizzes", {
    headers: value ? { authorization: value } : {},
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", secret);
  run.mockResolvedValue({ weekStart: "2026-11-28", results: [] });
});
afterEach(() => vi.unstubAllEnvs());
describe("retired scheduler readiness check", () => {
  it("fails closed without configured credentials", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(request())).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });
  it("fails closed when the configured scheduler secret is too short", async () => {
    vi.stubEnv("CRON_SECRET", "weak");
    expect((await GET(request("Bearer weak"))).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });
  it.each([
    undefined,
    "Bearer wrong",
    "Basic scheduler-test-secret-not-a-real-credential",
    `Bearer ${secret.slice(0, -1)}x`,
  ])("rejects missing or incorrect authorization %s", async (value) => {
    expect((await GET(request(value))).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
  it("reads readiness without generating with the configured Bearer secret", async () => {
    const response = await GET(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    expect(run).toHaveBeenCalledOnce();
    expect(await response.json()).toMatchObject({ weekStart: "2026-11-28" });
  });
  it("hides raw database or storage failures", async () => {
    run.mockRejectedValue(new Error("private database details"));
    const response = await GET(request(`Bearer ${secret}`));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain(
      "private database details",
    );
  });
});
