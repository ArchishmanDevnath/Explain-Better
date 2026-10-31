"use client";

import { KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AuthForms, Notice, PasswordField, type AuthMode } from "@/components/account/auth-forms";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { DeleteAccount } from "@/components/small-forms";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { track } from "@/lib/analytics";
import { friendlyAuthError, PASSWORD_MIN } from "@/lib/auth-messages";
import { guestSessionMessage } from "@/lib/session-messages";
import { createClient } from "@/lib/supabase/client";

const PERKS = [
  { n: "I", title: "Your answers, anywhere", body: "Pick up on your phone where you left off on your laptop." },
  { n: "II", title: "Your progress, kept", body: "Streaks, scores and every revision stay safe in your account." },
  { n: "III", title: "Still free, still private", body: "No public profile. Only you can see what you write." },
];

export function AccountView({ mode, reset, linkError, welcome }: { mode: AuthMode; reset: boolean; linkError: boolean; welcome: boolean }) {
  const auth = useAuth();

  if (auth.status === "error") {
    return <RetryState message={`${guestSessionMessage(auth.errorCode)} Please try again.`} onRetry={auth.retry} />;
  }
  if (auth.status === "loading") {
    return (
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2" aria-busy="true">
        <Skeleton className="h-80 rounded-3xl" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    );
  }

  if (auth.isAnonymous) {
    return (
      <div className="mx-auto grid max-w-5xl items-stretch gap-6 md:grid-cols-[1.05fr_1fr]">
        <section className="animate-rise relative order-2 overflow-hidden rounded-[2rem] border bg-primary p-6 text-primary-foreground shadow-lifted sm:p-10 md:order-none" data-tilt="2">
          <div aria-hidden="true" className="orbit-art" />
          <p className="text-xs font-semibold tracking-[0.3em] uppercase opacity-80">Your account</p>
          <h2 className="mt-4 font-display text-3xl leading-[1.05] font-semibold sm:text-5xl">
            Keep every <em className="font-medium">idea</em> you&apos;ve made clearer.
          </h2>
          <ol className="mt-8 space-y-5">
            {PERKS.map((p, i) => (
              <li key={p.n} className="animate-rise flex gap-4" style={{ "--i": i + 1 } as React.CSSProperties}>
                <span className="font-display text-lg italic opacity-70 tabular-nums">{p.n}</span>
                <span>
                  <span className="block font-medium">{p.title}</span>
                  <span className="text-sm opacity-80">{p.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section className="glint animate-rise rounded-[2rem] border bg-card p-5 shadow-soft sm:p-8" style={{ "--i": 1 } as React.CSSProperties}>
          <h1 className="mb-5 font-display text-3xl font-semibold md:sr-only">{mode === "login" ? "Welcome back" : "Save your progress"}</h1>
          {linkError && (
            <div className="mb-5">
              <Notice>That link didn&apos;t work. It may have expired or been opened in a different browser. Please log in below.</Notice>
            </div>
          )}
          <AuthForms initialMode={mode} />
        </section>
      </div>
    );
  }

  return <SignedIn email={auth.email ?? ""} reset={reset} welcome={welcome} onSignOut={auth.signOut} />;
}

function SignedIn({ email, reset, welcome, onSignOut }: { email: string; reset: boolean; welcome: boolean; onSignOut: () => Promise<void> }) {
  const [signingOut, setSigningOut] = useState(false);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="animate-rise relative overflow-hidden rounded-[2rem] border bg-card p-8 text-center shadow-soft">
        <span
          aria-hidden="true"
          className="mx-auto flex size-20 items-center justify-center rounded-full border-2 border-primary/30 bg-accent font-display text-4xl font-semibold text-accent-foreground uppercase"
        >
          {email.slice(0, 1)}
        </span>
        <p className="mt-4 text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">Signed in as</p>
        <h1 className="mt-1 font-display text-2xl font-semibold break-all sm:text-3xl">{email}</h1>
        {welcome && (
          <div className="mx-auto mt-4 max-w-md">
            <Notice tone="success">You&apos;re all set. Your answers are saved to this account.</Notice>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/progress" className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-soft transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Go to my dashboard
          </Link>
          <Button
            variant="outline"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              track("logout");
              await onSignOut();
            }}
          >
            <LogOut aria-hidden="true" />
            {signingOut ? "Logging out…" : "Log out"}
          </Button>
        </div>
      </section>

      <PasswordCard highlight={reset} />

      <section className="animate-rise rounded-[2rem] border bg-card p-6 shadow-soft" style={{ "--i": 2 } as React.CSSProperties}>
        <h2 className="font-display text-xl font-semibold">Your data</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Only you can see your answers and feedback. Deleting your account removes all of it for good.
        </p>
        <div className="mt-3">
          <DeleteAccount />
        </div>
      </section>
    </div>
  );
}

function PasswordCard({ highlight }: { highlight: boolean }) {
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < PASSWORD_MIN) return setError(`Please use at least ${PASSWORD_MIN} characters.`);
    setState("saving");
    setError(null);
    try {
      const { error: authError } = await createClient().auth.updateUser({ password });
      if (authError) {
        setState("idle");
        return setError(friendlyAuthError(authError, "password"));
      }
      setPassword("");
      setState("saved");
    } catch {
      setState("idle");
      setError("Something went wrong. Please try again.");
    }
  }

  return (
    <section
      className={`animate-rise rounded-[2rem] border bg-card p-6 shadow-soft ${highlight ? "ring-2 ring-ring/60" : ""}`}
      style={{ "--i": 1 } as React.CSSProperties}
      aria-labelledby="password-title"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <KeyRound aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 id="password-title" className="font-display text-xl font-semibold">
            {highlight ? "Choose a new password" : "Password"}
          </h2>
          <p className="text-sm text-muted-foreground">Set or change the password you use to log in.</p>
        </div>
      </div>
      <form onSubmit={onSubmit} className="mt-4 space-y-3" noValidate>
        <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" hint={`At least ${PASSWORD_MIN} characters.`} />
        {error && <Notice>{error}</Notice>}
        {state === "saved" && <Notice tone="success">Password saved. Use it next time you log in.</Notice>}
        <Button type="submit" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save password"}
        </Button>
      </form>
    </section>
  );
}
