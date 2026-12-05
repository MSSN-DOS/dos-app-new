import { z } from "zod";

export const quizRemovalSchema = z.object({
  action: z.enum(["archive", "remove", "restore"]),
  title: z.string().trim().min(1).max(200),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters").max(1000),
  revision: z.number().int().nonnegative(),
});
export type QuizRemovalInput = z.infer<typeof quizRemovalSchema>;
