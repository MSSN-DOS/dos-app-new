import type { SubmittedAnswerInput } from "@/lib/validation/attempts";
export interface QuizIntroductionData {
  title: string;
  description: string;
  instructions: string;
  durationSeconds: number | null;
  passMark: number;
  questionCount: number;
  totalMarks: number;
  coverImageUrl: string | null;
  allowMultipleAttempts: boolean;
  allowResume: boolean;
  deductMarksForWrong: boolean;
  hasOpenAttempt: boolean;
  canStart: boolean;
  windowOpen: boolean;
  maxAttempts?: number | null;
  completedAttempts?: number;
}
export interface StudentQuizQuestion {
  id: number;
  questionType: "options" | "fill_in_gap" | "essay" | "multi_answer" | "numeric";
  numericUnit?: string;
  bodyRichText: string;
  marks: number;
  options: { id: number; optionText: string }[];
  blankIndexes: number[];
  passage: { id: number; title: string | null; bodyRichText: string } | null;
}
export interface StudentQuizAttempt {
  attemptId: number;
  attemptNumber: number;
  title: string;
  instructions: string;
  durationSeconds: number | null;
  startedAt: string;
  savedAnswers: SubmittedAnswerInput[];
  loseFocusPolicy: "ignore" | "warn" | "auto_submit";
  autoNextQuestion: boolean;
  showCalculator: boolean;
  allowResume: boolean;
  deductMarksForWrong: boolean;
  questions: StudentQuizQuestion[];
}
export interface StudentQuizReview {
  title: string;
  quizType: "topic" | "course";
  status: "awaiting_grading" | "held" | "released" | "hidden";
  score?: number;
  passed?: boolean;
  questions: {
    id: number;
    bodyRichText: string;
    questionType: StudentQuizQuestion["questionType"];
    ownAnswers: { value: string; richText: boolean; label?: string }[];
    outcome: "correct" | "incorrect" | "unanswered" | "graded";
    correctOptions: string[];
    acceptedAnswers: string[];
    numericAnswer?: number | null;
    numericTolerance?: number;
    numericUnit?: string;
  }[];
}
