import { z } from "zod";

export const quizActivityQuerySchema = z.object({
  search: z.string().trim().max(200).default(""),
  type: z.enum(["all", "course", "topic"]).default("all"),
  status: z.enum(["all", "pending", "released", "unattempted"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});
export const quizActivityDetailQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});
export type QuizActivityQuery = z.infer<typeof quizActivityQuerySchema>;
