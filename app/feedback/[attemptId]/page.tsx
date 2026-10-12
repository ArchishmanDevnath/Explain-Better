import { FeedbackView } from "@/components/feedback-view";

export const metadata = { title: "Feedback" };

export default async function FeedbackPage({ params }: PageProps<"/feedback/[attemptId]">) {
  const { attemptId } = await params;
  return <FeedbackView attemptId={attemptId} />;
}
