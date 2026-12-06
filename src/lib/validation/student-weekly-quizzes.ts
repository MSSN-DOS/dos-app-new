import { z } from "zod";
export const studentWeeklyStartSchema = z.object({
  courseId: z.number().int().positive(),
});
export type StudentWeeklyCoursesResponse = {
  data: {
    open: boolean;
    weekStart: string;
    closesAt: string;
    courses: {
      id: number;
      code: string;
      title: string;
      state: "start" | "resume" | "completed" | "unavailable";
    }[];
  };
};
