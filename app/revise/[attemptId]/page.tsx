import { ReviseView } from "@/components/revise-view";

export const metadata = { title: "Revise" };

export default async function RevisePage({ params }: PageProps<"/revise/[attemptId]">) {
  const { attemptId } = await params;
  return <ReviseView attemptId={attemptId} />;
}
