import { FeedbackView } from "@/components/feedback-view";

export default async function FeedbackPage({ params }: PageProps<"/feedback/[attemptId]">) {
  const { attemptId } = await params;
  return <FeedbackView attemptId={attemptId} />;
}
