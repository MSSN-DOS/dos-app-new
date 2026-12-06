const DAY = 86_400_000;
const WAT = 3_600_000;
/** Current Saturday throughout its weekend, otherwise the upcoming Saturday. */
export function weeklyQuizWindow(now = new Date()) {
  const local = new Date(now.getTime() + WAT);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const dow = local.getUTCDay();
  const saturday = day + (dow === 0 ? -1 : (6 - dow + 7) % 7) * DAY;
  const start = new Date(saturday - WAT);
  return {
    weekStart: new Date(saturday).toISOString().slice(0, 10),
    sourceStart: new Date(start.getTime() - 7 * DAY),
    sourceEnd: start,
    due: now >= start && now.getTime() < start.getTime() + 2 * DAY,
  };
}
export interface WeeklyCandidate {
  id: number;
  sourceQuizId: number;
  current: boolean;
  signature: string;
  questionType: string;
}
/** Current-week questions always take priority over older duplicates. */
export function chooseWeeklyPool<T extends WeeklyCandidate>(rows: T[], limit = 500): T[] {
  const unique = new Map<string, T>();
  for (const row of [...rows].sort((a, b) => Number(b.current) - Number(a.current))) {
    if (row.questionType === "essay" || unique.has(row.signature)) continue;
    unique.set(row.signature, row);
  }
  const current = [...unique.values()].filter((row) => row.current);
  if (current.length >= 50) return current.slice(0, limit);
  return [...unique.values()].slice(0, limit);
}
