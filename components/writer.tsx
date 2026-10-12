"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  AI_PRIVACY_NOTE,
  BODY_MAX_CHARS,
  DRAFT_SAVE_DEBOUNCE_MS,
  WORDS_GUIDE_HIGH,
  WORDS_GUIDE_LOW,
  WORDS_HARD_CAP,
  WORDS_MIN,
} from "@/lib/constants";
import { track } from "@/lib/analytics";
import { countWords } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/client";
import type { Challenge } from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "local";

function draftKey(challengeId: string, parentAttemptId?: string) {
  return parentAttemptId ? `eb:draft:${challengeId}:${parentAttemptId}` : `eb:draft:${challengeId}`;
}

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage full or blocked: the database copy still works.
  }
}

function wordGuide(words: number): string {
  if (words === 0) return `Aim for about ${WORDS_GUIDE_LOW}–${WORDS_GUIDE_HIGH} words.`;
  if (words > WORDS_HARD_CAP) return `${words} words. The limit is ${WORDS_HARD_CAP}, so try trimming a little.`;
  if (words > WORDS_GUIDE_HIGH) return `${words} words. A bit long. Shorter is often clearer.`;
  if (words < WORDS_GUIDE_LOW) return `${words} words. Aim for about ${WORDS_GUIDE_LOW}–${WORDS_GUIDE_HIGH}.`;
  return `${words} words. Nice length.`;
}

export function Writer({
  challenge,
  parentAttemptId,
  initialBody,
}: {
  challenge: Challenge;
  /** Set when revising: the attempt being improved. */
  parentAttemptId?: string;
  /** Starting text when there is no saved draft (the original answer, for revisions). */
  initialBody?: string;
}) {
  const router = useRouter();
  const auth = useAuth();
  const key = draftKey(challenge.id, parentAttemptId);
  const isRevision = Boolean(parentAttemptId);

  useEffect(() => {
    track(isRevision ? "revision_started" : "challenge_started", { challenge: challenge.slug });
  }, [isRevision, challenge.slug]);

  const [body, setBody] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Load the draft: this device first, then the database.
  useEffect(() => {
    if (loaded || auth.status === "loading") return;
    let cancelled = false;
    async function load() {
      const local = readLocal(key);
      let text = local;
      if (!local && auth.status === "ready") {
        const { data } = await createClient()
          .from("drafts")
          .select("body")
          .eq("challenge_id", challenge.id)
          .filter("parent_attempt_id", parentAttemptId ? "eq" : "is", parentAttemptId ?? null)
          .maybeSingle();
        text = data?.body ?? "";
      }
      if (cancelled) return;
      const start = text || initialBody || "";
      if (start) setBody(start);
      setLoaded(true);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [auth.status, challenge.id, key, loaded, initialBody, parentAttemptId]);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  function saveToDatabase(text: string) {
    clearTimeout(saveTimer.current);
    if (auth.status !== "ready") {
      setSaveState("local");
      return;
    }
    saveTimer.current = setTimeout(async () => {
      setSaveState("saving");
      const { error } = await createClient()
        .from("drafts")
        .upsert(
          {
            challenge_id: challenge.id,
            parent_attempt_id: parentAttemptId ?? null,
            body: text,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,challenge_id,parent_attempt_id" },
        );
      setSaveState(error ? "local" : "saved");
    }, DRAFT_SAVE_DEBOUNCE_MS);
  }

  function onChange(text: string) {
    setBody(text);
    setMessage(null);
    writeLocal(key, text);
    saveToDatabase(text);
  }

  const words = countWords(body);

  async function onSubmit() {
    if (words < WORDS_MIN) {
      setMessage(
        `Add a little more first. A clear explanation usually needs at least ${WORDS_MIN} words.`,
      );
      return;
    }
    if (words > WORDS_HARD_CAP) {
      setMessage(`Please trim it to ${WORDS_HARD_CAP} words or fewer before submitting.`);
      return;
    }
    if (auth.status !== "ready") return;

    setSubmitting(true);
    setMessage(null);
    clearTimeout(saveTimer.current);
    // Save the attempt BEFORE asking for feedback, so it is never lost.
    const supabase = createClient();
    const { data, error } = await supabase
      .from("attempts")
      .insert({
        challenge_id: challenge.id,
        parent_attempt_id: parentAttemptId ?? null,
        body,
        word_count: words,
      })
      .select("id")
      .single();
    if (error || !data) {
      setSubmitting(false);
      setMessage("We couldn't save your answer just now. It's still here. Please try again.");
      return;
    }
    writeLocal(key, "");
    void supabase
      .from("drafts")
      .delete()
      .eq("challenge_id", challenge.id)
      .filter("parent_attempt_id", parentAttemptId ? "eq" : "is", parentAttemptId ?? null);
    track(isRevision ? "revision_submitted" : "answer_submitted", { challenge: challenge.slug, words });
    router.push(`/feedback/${data.id}`);
  }

  const saveLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "saved"
        ? "Draft saved"
        : saveState === "local"
          ? "Draft saved on this device"
          : "";

  return (
    <div className="space-y-3">
      <label htmlFor="answer" className="sr-only">
        Your explanation
      </label>
      <Textarea
        id="answer"
        value={body}
        onChange={(e) => onChange(e.target.value)}
        maxLength={BODY_MAX_CHARS}
        disabled={!loaded}
        placeholder={loaded ? "Write your explanation here…" : "Loading your draft…"}
        className="min-h-60 bg-card text-base leading-relaxed"
      />
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>{wordGuide(words)}</span>
        <span className="shrink-0 text-xs">{saveLabel}</span>
      </div>

      {message && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm" role="status">
          {message}
        </p>
      )}
      {auth.status === "error" && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm" role="status">
          We couldn&apos;t start your session. Your draft is safe on this device.{" "}
          <button type="button" className="underline underline-offset-4" onClick={auth.retry}>
            Try again
          </button>
        </p>
      )}

      <Button
        size="lg"
        className="h-12 w-full text-base"
        onClick={onSubmit}
        disabled={submitting || auth.status !== "ready" || !loaded}
      >
        {submitting ? "Saving…" : auth.status === "loading" ? "Getting ready…" : isRevision ? "Submit revision" : "Submit for feedback"}
      </Button>
      <p className="text-xs text-muted-foreground">{AI_PRIVACY_NOTE}</p>
    </div>
  );
}
