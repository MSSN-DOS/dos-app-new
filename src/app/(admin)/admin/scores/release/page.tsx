import { redirect } from "next/navigation";

export default function ScoreReleasePage() {
  redirect("/admin/quizzes?tab=activity");
}
