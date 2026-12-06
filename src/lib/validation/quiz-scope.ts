import { z } from "zod";

export const quizScopeSchema = z
  .object({
    revision: z.number().int().min(0),
    courseId: z.number().int().positive().nullable(),
    topicId: z.number().int().positive().nullable(),
    jambSubjectId: z.number().int().positive().nullable(),
  })
  .superRefine((scope, ctx) => {
    if ((scope.courseId === null) === (scope.jambSubjectId === null)) {
      ctx.addIssue({
        code: "custom",
        path: ["courseId"],
        message: "Choose one course or JAMB subject",
      });
    }
    if (scope.topicId !== null && scope.courseId === null) {
      ctx.addIssue({
        code: "custom",
        path: ["topicId"],
        message: "Topics must belong to a course",
      });
    }
  });
export type QuizScopeInput = z.infer<typeof quizScopeSchema>;
export interface QuizScopeDetails {
  quizType: "topic" | "course";
  revision: number;
  courseId: number | null;
  topicId: number | null;
  jambSubjectId: number | null;
  courseLabel: string;
  topicLabel: string | null;
}
