import { notFound } from "next/navigation";
import { z } from "zod";
import { ReviseView } from "@/components/revise-view";

export const metadata = { title: "Revise" };

export default async function RevisePage({ params }: PageProps<"/revise/[attemptId]">) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  return <ReviseView attemptId={attemptId} />;
}
