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

export interface CumulativeCandidate extends WeeklyCandidate {
  topicId: number | null;
  coursePriority: boolean;
}
/** Freeze a bounded pool without allowing large/recent sources to erase topics. */
export function chooseCumulativePool<T extends CumulativeCandidate>(
  rows: T[],
  limit = 500,
): T[] {
  const unique = new Map<string, T>();
  for (const row of [...rows].sort(
    (a, b) => Number(b.coursePriority) - Number(a.coursePriority),
  )) {
    if (!["options", "fill_in_gap"].includes(row.questionType)) continue;
    const key = `${row.topicId ?? "course"}:${row.signature}`;
    if (!unique.has(key)) unique.set(key, row);
  }
  const all = [...unique.values()];
  const topics = [
    ...new Set(all.flatMap((row) => (row.topicId == null ? [] : [row.topicId]))),
  ];
  if (topics.length > 50)
    throw new Error(
      "More than 50 eligible topics need administrator review before generating a weekly quiz.",
    );
  const reserved = topics.map((topic) => all.find((row) => row.topicId === topic)!);
  const ids = new Set(reserved.map((row) => row.id));
  return [...reserved, ...all.filter((row) => !ids.has(row.id))].slice(0, limit);
}
