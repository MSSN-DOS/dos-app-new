import { QuizzesView } from "@/components/teaching/quizzes-view";

export default async function AdminQuizzesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return (
    <QuizzesView
      basePath="/admin/quizzes"
      initialTab={tab === "activity" ? "activity" : "all"}
    />
  );
}
