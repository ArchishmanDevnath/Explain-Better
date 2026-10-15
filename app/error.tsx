"use client";

import Link from "next/link";
import { RetryState } from "@/components/retry-state";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <RetryState message="Something went wrong on our side. Please try again." onRetry={reset} />
      <p className="text-center text-sm">
        <Link
          href="/challenges"
          className="inline-flex min-h-11 items-center rounded text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Back to challenges
        </Link>
      </p>
    </div>
  );
}
