"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Calm error message with a Retry button. Without onRetry it reloads the page data. */
export function RetryState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const router = useRouter();
  return (
    <div className="rounded-xl border bg-card p-6 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button className="mt-4" variant="outline" onClick={onRetry ?? (() => router.refresh())}>
        Retry
      </Button>
    </div>
  );
}
