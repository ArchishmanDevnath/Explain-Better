"use client";

import { ArrowRight, BarChart3, PenLine, Pencil, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { pickAnotherChallenge } from "@/lib/challenge-picker";
import { draftKey, writeLocalDraft } from "@/lib/drafts";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Navigate to a random published challenge this person hasn't tried yet. */
export async function goToAnotherChallenge(
  router: ReturnType<typeof useRouter>,
  currentSlug: string | null,
) {
  try {
    const supabase = createClient();
    const [challengesRes, attemptsRes] = await Promise.all([
      supabase.from("challenges").select("id, slug").eq("is_published", true),
      supabase.from("attempts").select("challenge_id"),
    ]);
    const challenges = (challengesRes.data ?? []) as { id: string; slug: string }[];
    const triedIds = new Set((attemptsRes.data ?? []).map((a) => a.challenge_id as string));
    const tried = challenges.filter((c) => triedIds.has(c.id)).map((c) => c.slug);
    const slug = pickAnotherChallenge(challenges.map((c) => c.slug), tried, currentSlug);
    router.push(slug ? `/challenge/${slug}` : "/challenges");
  } catch {
    router.push("/challenges");
  }
}

export function TryAnotherButton({
  currentSlug,
  primary = false,
  className,
}: {
  currentSlug: string | null;
  primary?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={primary ? "default" : "outline"}
      size={primary ? "lg" : "default"}
      className={cn("group", primary ? "h-12 w-full text-base" : "h-12 w-full", className)}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await goToAnotherChallenge(router, currentSlug);
      }}
    >
      {!primary && <Shuffle aria-hidden="true" />}
      {busy ? "Finding one…" : primary ? "Next challenge" : "Try another challenge"}
      {primary && !busy && (
        <ArrowRight
          aria-hidden="true"
          className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      )}
    </Button>
  );
}

export interface ActionAttempt {
  id: string;
  body: string;
  parentAttemptId: string | null;
  challengeId: string;
  challengeSlug: string;
}

async function deleteAttempt(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/attempts/${id}`, { method: "DELETE" });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * The actions under an answer. "waiting"/"error": no feedback yet, so the answer
 * can still be edited. "ready": feedback exists, so Revise is the edit path.
 */
export function AnswerActions({
  attempt,
  mode,
  onRetry,
  showRetry = true,
  onBeforeLeave,
}: {
  attempt: ActionAttempt;
  mode: "waiting" | "error" | "ready";
  onRetry?: () => void;
  showRetry?: boolean;
  /** Called before leaving (e.g. to cancel a pending feedback request). */
  onBeforeLeave?: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState<null | "edit" | "delete">(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function onEdit() {
    setWorking("edit");
    setProblem(null);
    onBeforeLeave?.();
    // Put the text back where the Writer looks for it: this device and the drafts table.
    const key = draftKey(attempt.challengeId, attempt.parentAttemptId);
    writeLocalDraft(key, attempt.body);
    await createClient()
      .from("drafts")
      .upsert(
        {
          challenge_id: attempt.challengeId,
          parent_attempt_id: attempt.parentAttemptId,
          body: attempt.body,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,challenge_id,parent_attempt_id" },
      );
    // The unscored attempt is replaced by whatever they submit next.
    await deleteAttempt(attempt.id);
    router.push(
      attempt.parentAttemptId ? `/revise/${attempt.parentAttemptId}` : `/challenge/${attempt.challengeSlug}`,
    );
  }

  async function onDelete() {
    setWorking("delete");
    setProblem(null);
    onBeforeLeave?.();
    if (await deleteAttempt(attempt.id)) {
      router.push("/challenges");
    } else {
      setWorking(null);
      setProblem("We couldn't delete it just now. Please try again.");
    }
  }

  const deleteControls = confirming ? (
    <div
      role="alertdialog"
      aria-labelledby={`delete-${attempt.id}`}
      className="animate-rise space-y-3 rounded-2xl border bg-card p-5 shadow-soft"
    >
      <p id={`delete-${attempt.id}`} className="text-sm font-medium">
        Delete this answer and its feedback? This can&apos;t be undone.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" onClick={onDelete} disabled={working !== null}>
          <Trash2 aria-hidden="true" />
          {working === "delete" ? "Deleting…" : "Yes, delete"}
        </Button>
        <Button variant="outline" onClick={() => setConfirming(false)} disabled={working !== null}>
          Cancel
        </Button>
      </div>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Trash2 aria-hidden="true" className="size-4" />
      {mode === "ready" ? "Delete this answer" : "Delete"}
    </button>
  );

  return (
    <div className="space-y-3">
      {mode === "ready" ? (
        // Sticky on phones so the next step is always in reach; inline from tablet up.
        <div className="sticky bottom-3 z-30 -mx-1 rounded-2xl border bg-background/85 p-2 shadow-lifted backdrop-blur-md md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
          <div className="flex gap-2">
            <Link
              href={`/revise/${attempt.id}`}
              className={buttonVariants({ size: "lg", className: "h-12 min-w-0 flex-1 text-base" })}
            >
              <PenLine aria-hidden="true" />
              Revise
            </Link>
            <TryAnotherButton currentSlug={attempt.challengeSlug} className="w-auto shrink-0" />
          </div>
        </div>
      ) : (
        <>
          {mode === "error" && showRetry && onRetry && (
            <Button size="lg" className="h-12 w-full text-base" onClick={onRetry} disabled={working !== null}>
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          )}
          <Button variant="outline" className="h-12 w-full" onClick={onEdit} disabled={working !== null}>
            <Pencil aria-hidden="true" />
            {working === "edit" ? "Opening…" : "Edit answer"}
          </Button>
          <TryAnotherButton currentSlug={attempt.challengeSlug} />
        </>
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-3">
        {mode === "ready" && (
          <Link
            href="/progress"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <BarChart3 aria-hidden="true" className="size-4" />
            View progress
          </Link>
        )}
        {!confirming && deleteControls}
      </div>
      {confirming && deleteControls}
      {problem && (
        <p className="text-center text-sm text-muted-foreground" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}
