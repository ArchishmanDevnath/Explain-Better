"use client";

import { CloudOff, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Calm error message with a Retry button. Without onRetry it reloads the page data. */
export function RetryState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const router = useRouter();
  return (
    <div className="animate-rise rounded-2xl border bg-card p-8 text-center shadow-soft">
      <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <CloudOff aria-hidden="true" className="size-5" />
      </span>
      <p className="mt-4 text-sm text-muted-foreground">{message}</p>
      <Button className="mt-5" variant="outline" onClick={onRetry ?? (() => router.refresh())}>
        <RotateCcw aria-hidden="true" />
        Retry
      </Button>
    </div>
  );
}
