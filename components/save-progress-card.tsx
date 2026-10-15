"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

const DISMISS_KEY = "eb:save-card-dismissed";

function readDismissed(): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function friendlyAuthError(error: { status?: number; code?: string; message?: string }, mode: Mode) {
  const text = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  if (error.status === 429 || text.includes("rate limit") || text.includes("rate_limit")) {
    return "Please try again in a few minutes. Your progress is safe on this device.";
  }
  if (mode === "save" && (text.includes("email_exists") || text.includes("already"))) {
    return "That email already has an account. Choose “Log in” instead.";
  }
  if (mode === "login" && (text.includes("signups not allowed") || text.includes("otp_disabled"))) {
    return "We couldn't find an account with that email. Use “Save your progress” first.";
  }
  return "Something went wrong sending the email. Please try again. Your progress is safe on this device.";
}

type Mode = "save" | "login";

/** Soft, dismissible card offering to save progress with an email (magic link). */
export function SaveProgressCard({ context, dismissible = true }: { context: string; dismissible?: boolean }) {
  const auth = useAuth();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [mode, setMode] = useState<Mode>("save");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const visible = auth.status === "ready" && auth.isAnonymous && !(dismissible && dismissed);

  useEffect(() => {
    if (visible) track("signup_prompted", { context });
  }, [visible, context]);

  if (!visible) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError("Please enter a valid email address.");
      return;
    }
    setState("sending");
    setError(null);
    const supabase = createClient();
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=/progress`;
    const { error: authError } =
      mode === "save"
        ? await supabase.auth.updateUser({ email: trimmed }, { emailRedirectTo })
        : await supabase.auth.signInWithOtp({
            email: trimmed,
            options: { emailRedirectTo, shouldCreateUser: false },
          });
    if (authError) {
      setState("idle");
      setError(friendlyAuthError(authError, mode));
      return;
    }
    setState("sent");
  }

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setDismissed(true);
  }

  return (
    <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" aria-labelledby="save-progress-title">
      <div className="flex items-start justify-between gap-3">
        <h2 id="save-progress-title" className="font-display text-lg font-semibold">
          {mode === "save" ? "Save your progress" : "Log in"}
        </h2>
        {dismissible && (
          <button
            type="button"
            onClick={dismiss}
            className="-mt-2 -mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Not now
          </button>
        )}
      </div>

      {state === "sent" ? (
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          Check your inbox for a link from us. Your progress stays safe on this device in the
          meantime.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mt-2 space-y-3">
          <p className="text-sm text-muted-foreground">
            {mode === "save"
              ? "Add your email so you can come back to your answers on any device. We'll send a link; no password needed."
              : "We'll email you a link. Logging in switches to that account; answers written as a guest on this device stay with the guest account."}
          </p>
          <label htmlFor={`email-${context}`} className="sr-only">
            Email address
          </label>
          <input
            id={`email-${context}`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none transition-[border-color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {error && (
            <p className="rounded-xl bg-info px-3.5 py-2.5 text-sm text-info-foreground" role="status">
              {error}
            </p>
          )}
          <Button type="submit" className="h-12 w-full" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : mode === "save" ? "Email me a link" : "Send login link"}
          </Button>
          <button
            type="button"
            className="min-h-11 w-full rounded text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onClick={() => {
              setMode(mode === "save" ? "login" : "save");
              setError(null);
            }}
          >
            {mode === "save" ? "Already saved before? Log in" : "Back to saving this progress"}
          </button>
        </form>
      )}
    </section>
  );
}
