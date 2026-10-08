import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default async function RevisePage({ params }: PageProps<"/revise/[attemptId]">) {
  const { attemptId } = await params;
  return (
    <div className="space-y-4 rounded-2xl border bg-card p-6 text-center">
      <h1 className="text-xl font-semibold">Revising is coming soon</h1>
      <p className="text-muted-foreground">
        Soon you&apos;ll be able to rewrite your answer here and see your before and after side by
        side.
      </p>
      <Link href={`/feedback/${attemptId}`} className={buttonVariants({ variant: "outline" })}>
        Back to your feedback
      </Link>
    </div>
  );
}
