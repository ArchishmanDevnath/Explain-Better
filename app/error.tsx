"use client";

import { RetryState } from "@/components/retry-state";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <RetryState message="Something went wrong on our side. Please try again." onRetry={reset} />;
}
