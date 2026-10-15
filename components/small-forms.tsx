"use client";

import { ThumbsDown, ThumbsUp, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { resetAnalytics, track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

async function postJson(url: string, body: unknown): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const focusRing = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** "Was this feedback helpful?" thumbs. */
export function FeedbackThumbs({ attemptId, initial }: { attemptId: string; initial: boolean | null }) {
  const [value, setValue] = useState<boolean | null>(initial);
  const [error, setError] = useState(false);

  async function choose(helpful: boolean) {
    const previous = value;
    setValue(helpful);
    setError(false);
    if (await postJson("/api/feedback/helpful", { attemptId, helpful })) {
      track("feedback_thumb", { helpful });
    } else {
      setValue(previous);
      setError(true);
    }
  }

  const button = (helpful: boolean, label: string, Icon: LucideIcon) => (
    <button
      type="button"
      onClick={() => choose(helpful)}
      aria-pressed={value === helpful}
      aria-label={label}
      className={cn(
        "press inline-flex size-11 items-center justify-center rounded-full border transition-colors",
        focusRing,
        value === helpful
          ? "border-primary bg-accent text-accent-foreground"
          : "bg-card text-muted-foreground hover:bg-accent/50 hover:text-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-[18px]" />
    </button>
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-card p-4 pl-6 shadow-soft">
      <span className="text-sm">{value === null ? "Was this feedback helpful?" : "Thanks for telling us."}</span>
      <div className="flex gap-2">
        {button(true, "Yes, helpful", ThumbsUp)}
        {button(false, "Not helpful", ThumbsDown)}
      </div>
      {error && <span className="text-sm text-muted-foreground">Couldn&apos;t save that. Try again?</span>}
    </div>
  );
}

/** Asked once, after someone's first revision ever. */
export function RevisionSurvey({ attemptId }: { attemptId: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  async function answer(feltBetter: boolean) {
    setError(false);
    if (await postJson("/api/revision-survey", { attemptId, feltBetter })) {
      try {
        localStorage.setItem("eb:revision-survey-done", "1");
      } catch {
        // ignore
      }
      track("revision_survey", { felt_better: feltBetter });
      setDone(true);
    } else {
      setError(true);
    }
  }

  if (done) {
    return (
      <p className="animate-fade rounded-3xl border bg-success p-5 text-sm text-success-foreground">
        Thank you, that really helps us.
      </p>
    );
  }
  return (
    <div className="animate-rise space-y-3 rounded-3xl border bg-card p-6 shadow-soft">
      <p className="font-medium">Did your second version feel better?</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => answer(true)}>
          Yes
        </Button>
        <Button variant="outline" onClick={() => answer(false)}>
          Not really
        </Button>
      </div>
      {error && <p className="text-sm text-muted-foreground">Couldn&apos;t save that. Try again?</p>}
    </div>
  );
}

/** Pro waitlist sign-up. */
export function ProWaitlist({ compact = false }: { compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error" | "invalid">("idle");
  const id = compact ? "waitlist-email-footer" : "waitlist-email";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setState("invalid");
      return;
    }
    setState("sending");
    setState((await postJson("/api/waitlist", { email: email.trim() })) ? "done" : "error");
  }

  if (state === "done") {
    return (
      <p className={cn("text-sm", !compact && "rounded-3xl border bg-card p-6 shadow-soft")} role="status">
        You&apos;re on the list. We&apos;ll email you when Pro is ready.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className={cn("space-y-3", !compact && "rounded-3xl border bg-card p-6 shadow-soft")}>
      <p className={cn(compact ? "text-xs" : "text-sm")}>
        <span className="font-semibold">Explain Better Pro is coming.</span>{" "}
        <span className="text-muted-foreground">Personalised practice plans. Join the waitlist.</span>
      </p>
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Email for the Pro waitlist
        </label>
        <input
          id={id}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 text-base outline-none transition-[border-color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        />
        <Button type="submit" variant="outline" disabled={state === "sending"}>
          {state === "sending" ? "Joining…" : "Join"}
        </Button>
      </div>
      {state === "invalid" && <p className="text-sm text-muted-foreground">Please enter a valid email.</p>}
      {state === "error" && (
        <p className="text-sm text-muted-foreground">Couldn&apos;t add you just now. Please try again.</p>
      )}
    </form>
  );
}

/** Deletes the account and all data, after an in-page confirmation. */
export function DeleteAccount() {
  const [step, setStep] = useState<"idle" | "confirm" | "deleting" | "error">("idle");

  async function onDelete() {
    setStep("deleting");
    if (!(await postJson("/api/account/delete", {}))) {
      setStep("error");
      return;
    }
    try {
      await createClient().auth.signOut({ scope: "local" });
    } catch {
      // the account is gone either way
    }
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith("eb:"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    resetAnalytics();
    // Full reload on purpose: it resets every in-memory state and starts a fresh guest session.
    window.location.replace(new URL("/", window.location.origin).href);
  }

  if (step === "idle") {
    return (
      <button
        type="button"
        onClick={() => setStep("confirm")}
        className={cn(
          "inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground",
          focusRing,
        )}
      >
        Delete my account and data
      </button>
    );
  }

  return (
    <div role="alertdialog" aria-labelledby="delete-title" className="animate-rise space-y-3 rounded-3xl border bg-card p-6 shadow-soft">
      <p id="delete-title" className="font-semibold">
        Delete everything?
      </p>
      <p className="text-sm text-muted-foreground">
        This permanently deletes your answers, feedback and drafts. It can&apos;t be undone.
      </p>
      {step === "error" && (
        <p className="text-sm">We couldn&apos;t delete your account just now. Please try again.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" onClick={onDelete} disabled={step === "deleting"}>
          {step === "deleting" ? "Deleting…" : "Yes, delete everything"}
        </Button>
        <Button variant="outline" onClick={() => setStep("idle")} disabled={step === "deleting"}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
