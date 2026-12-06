import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getDb, getDbClient } from "../lib/db";
import { adoptSessionBaseline } from "../lib/db/academic-session-baseline";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  else if (existsSync(".env")) process.loadEnvFile(".env");
  const journal = JSON.parse(
    readFileSync(resolve("drizzle/meta/_journal.json"), "utf8"),
  ) as { entries: { tag: string; when: number }[] };
  const index = journal.entries.findIndex(
    (entry) => entry.tag === "0015_academic_session_baseline",
  );
  if (index < 0)
    throw new Error("Expected generated academic-session baseline is missing.");
  const hash = (tag: string) =>
    createHash("sha256")
      .update(readFileSync(resolve("drizzle", `${tag}.sql`)))
      .digest("hex");
  const entry = journal.entries[index];
  const result = await adoptSessionBaseline(
    getDb(),
    { hash: hash(entry.tag), when: entry.when },
    journal.entries.slice(0, index).map((entry) => hash(entry.tag)),
    process.argv.includes("--apply"),
  );
  console.log(
    result.alreadyApplied
      ? "Academic-session baseline is already registered."
      : result.applied
        ? "Verified existing academic-session schema and registered its baseline. Run pnpm db:migrate to apply the weekly-quiz migration."
        : "Existing academic-session baseline verified. Dry run only; repeat with --apply to register the baseline before pnpm db:migrate.",
  );
}
main()
  .catch(() => {
    console.error(
      "Academic-session baseline adoption failed. No schema was altered. Check migration history and the required schema before retrying.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await getDbClient().end();
    } catch {
      /* No client exists when configuration fails. */
    }
  });
