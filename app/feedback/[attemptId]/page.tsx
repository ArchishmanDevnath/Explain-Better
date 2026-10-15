import { notFound } from "next/navigation";
import { z } from "zod";
import { FeedbackView } from "@/components/feedback-view";

export const metadata = { title: "Feedback" };

export default async function FeedbackPage({ params }: PageProps<"/feedback/[attemptId]">) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  return <FeedbackView attemptId={attemptId} />;
}
