import { notFound } from "next/navigation";
import { z } from "zod";
import { CompareView } from "@/components/compare-view";

export const metadata = { title: "Before and after" };

export default async function ComparePage({ params }: PageProps<"/compare/[attemptId]">) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  return <CompareView attemptId={attemptId} />;
}
