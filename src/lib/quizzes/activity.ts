export interface ActivityCounts {
  students: number;
  submissions: number;
  pending: number;
  released: number;
  ungraded: number;
}
export interface QuizActivityRow extends ActivityCounts {
  id: number;
  title: string;
  quizType: "topic" | "course";
  author: string;
  publishedAt: string | null;
  courseCode: string | null;
  subjectName: string | null;
  status: string;
  removedAt: string | null;
  isTest: boolean;
  excludedFromScoring: boolean;
}
export interface ActivityPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface QuizActivityResponse {
  data: QuizActivityRow[];
  summary: { submissions: number; pending: number; released: number };
  meta: ActivityPagination;
}
export interface ActivityAttempt {
  id: number;
  number: number;
  submittedAt: string;
  releasedAt: string | null;
  score: string | null;
}
export interface ActivityParticipant {
  userId: number;
  fullName: string;
  identifier: string;
  attempts: ActivityAttempt[];
}
export interface QuizActivityDetailResponse {
  data: {
    quiz: QuizActivityRow;
    participants: ActivityParticipant[];
    history: { action: string; at: string; actor: string; count: number | null }[];
    historyAvailable: boolean;
  };
  meta: ActivityPagination;
}
export function activityStatus(
  row: ActivityCounts & { removedAt: string | null; status: string },
): string {
  if (row.removedAt) return "Removed";
  if (row.status !== "published") return "Unpublished";
  if (!row.submissions) return "No submissions";
  if (row.pending && row.released) return "Partly released";
  if (row.pending) return "Awaiting release";
  return "Released";
}
