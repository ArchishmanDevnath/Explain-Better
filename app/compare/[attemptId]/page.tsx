import { CompareView } from "@/components/compare-view";

export const metadata = { title: "Before and after" };

export default async function ComparePage({ params }: PageProps<"/compare/[attemptId]">) {
  const { attemptId } = await params;
  return <CompareView attemptId={attemptId} />;
}
