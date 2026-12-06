import { describe, expect, it, vi } from "vitest";
import {
  adoptSessionBaseline,
  type SessionBaselineState,
} from "./academic-session-baseline";
import type { Db } from "@/lib/db";
const state: SessionBaselineState = {
  table: true,
  columns: true,
  sessionColumn: true,
  foreignKey: true,
  constraints: true,
  policy: true,
  rls: true,
};
function setup(schema: SessionBaselineState = state, hashes = ["prior"]) {
  const execute = vi
    .fn()
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ present: true }])
    .mockResolvedValueOnce(hashes.map((hash) => ({ hash })))
    .mockResolvedValueOnce([schema])
    .mockResolvedValue([]);
  const db = {
    transaction: (run: (tx: { execute: typeof execute }) => unknown) => run({ execute }),
  } as unknown as Db;
  return { db, execute };
}
describe("safe adoption of pre-existing academic-session schema", () => {
  it("defaults to verification only without a migration write", async () => {
    const { db, execute } = setup();
    await expect(
      adoptSessionBaseline(db, { hash: "baseline", when: 123 }, ["prior"]),
    ).resolves.toEqual({ alreadyApplied: false, applied: false });
    expect(execute).toHaveBeenCalledTimes(4);
  });
  it("registers the generated hash only after schema and history validation", async () => {
    const { db, execute } = setup();
    await expect(
      adoptSessionBaseline(db, { hash: "baseline", when: 123 }, ["prior"], true),
    ).resolves.toEqual({ alreadyApplied: false, applied: true });
    expect(execute).toHaveBeenCalledTimes(5);
  });
  it.each(["sessionColumn", "foreignKey", "constraints", "policy", "rls"] as const)(
    "refuses an incomplete %s without writing",
    async (key) => {
      const { db, execute } = setup({ ...state, [key]: false });
      await expect(
        adoptSessionBaseline(db, { hash: "baseline", when: 123 }, ["prior"], true),
      ).rejects.toThrow("baseline is incomplete");
      expect(execute).toHaveBeenCalledTimes(4);
    },
  );
  it("refuses missing earlier migration hashes", async () => {
    const { db, execute } = setup(state, []);
    await expect(
      adoptSessionBaseline(db, { hash: "baseline", when: 123 }, ["prior"], true),
    ).rejects.toThrow("Earlier migration hashes");
    expect(execute).toHaveBeenCalledTimes(3);
  });
  it("is idempotent for an already recorded baseline", async () => {
    const { db, execute } = setup(state, ["prior", "baseline"]);
    await expect(
      adoptSessionBaseline(db, { hash: "baseline", when: 123 }, ["prior"], true),
    ).resolves.toEqual({ alreadyApplied: true, applied: false });
    expect(execute).toHaveBeenCalledTimes(3);
  });
});
