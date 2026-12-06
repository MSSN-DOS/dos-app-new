import { createHash } from "node:crypto";
import { QuizAuthoringError } from "@/lib/api/quiz-authoring";

/** Seed is generated server-side once; only selected IDs/order are persisted. */
export function sampleAutomaticQuestions<T extends { id: number }>(
  rows: T[],
  target: number,
  seed: string,
): T[] {
  const unique = [...new Map(rows.map((row) => [row.id, row])).values()];
  const limit = Math.min(50, Math.max(1, Math.floor(target)), unique.length);
  const shuffled = [...unique];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const hash = createHash("sha256").update(`${seed}:${index}`).digest();
    const swap = hash.readUInt32BE(0) % (index + 1);
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled.slice(0, limit);
}

/** Never widen a frozen attempt back to the entire pool, including when empty. */
export function questionsForAttempt<T extends { id: number }>(
  rows: T[],
  selectedIds?: number[] | null,
): T[] {
  if (selectedIds == null) return rows;
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (
    selectedIds.length === 0 ||
    new Set(selectedIds).size !== selectedIds.length ||
    selectedIds.some((id) => !byId.has(id))
  ) {
    throw new QuizAuthoringError(
      409,
      "The questions saved for this attempt are unavailable. Contact an administrator.",
    );
  }
  return selectedIds.map((id) => byId.get(id)!);
}

/** Keep current-week questions ahead of historical supplements in every attempt. */
export function sampleWeeklyQuestions<T extends { id: number }>(
  rows: T[],
  target: number,
  seed: string,
  currentWeekCount: number,
): T[] {
  const unique = [...new Map(rows.map((row) => [row.id, row])).values()];
  const current = unique.slice(0, Math.max(0, Math.min(unique.length, currentWeekCount)));
  if (!current.length) return sampleAutomaticQuestions(unique, target, seed);
  const first = sampleAutomaticQuestions(current, target, `${seed}:current`);
  const remaining = Math.min(50, target) - first.length;
  return remaining > 0
    ? [
        ...first,
        ...sampleAutomaticQuestions(
          unique.slice(current.length),
          remaining,
          `${seed}:history`,
        ),
      ]
    : first;
}
