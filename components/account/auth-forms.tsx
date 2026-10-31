"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { friendlyAuthError, PASSWORD_MIN, validEmail } from "@/lib/auth-messages";
import { rememberGuest } from "@/lib/guest-merge";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type AuthMode = "create" | "login" | "forgot";

const inputClass =
  "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export function Field({
  label,
  hint,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input id={id} className={inputClass} {...props} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "new-password" | "current-password";
  hint?: string;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, "pr-12")}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {shown ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </button>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success"; children: React.ReactNode }) {
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-sm",
        tone === "success" ? "bg-success text-success-foreground" : "bg-info text-info-foreground",
      )}
    >
      {children}
    </p>
  );
}

/**
 * Create an account, log in, or reset a password. Creating an account upgrades the current
 * guest in place (same user id), so nothing written so far is lost.
 */
export function AuthForms({
  initialMode = "create",
  next = "/progress",
  compact = false,
}: {
  initialMode?: AuthMode;
  next?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const auth = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  function switchTo(m: AuthMode) {
    setMode(m);
    setError(null);
    setSent(null);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError("Something went wrong. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const trimmed = email.trim().toLowerCase();

  async function onCreate() {
    if (!validEmail(trimmed)) return setError("Please enter a valid email address.");
    if (password.length < PASSWORD_MIN) return setError(`Please choose a password of at least ${PASSWORD_MIN} characters.`);
    await run(async () => {
      const supabase = createClient();
      const { data, error: e } = await supabase.auth.updateUser(
        { email: trimmed, password },
        { emailRedirectTo: callbackUrl(next) },
      );
      if (e) return setError(friendlyAuthError(e, "create"));
      if (data.user?.email === trimmed) {
        // Email confirmation is off in Supabase: the account is ready now.
        track("signup_completed", { method: "password" });
        router.push(`${next}${next.includes("?") ? "&" : "?"}welcome=1`);
        return;
      }
      setSent(`Almost there. We've sent a link to ${trimmed}. Open it to confirm your email and finish creating your account.`);
    });
  }

  async function onLogin() {
    if (!validEmail(trimmed)) return setError("Please enter a valid email address.");
    if (!password) return setError("Please enter your password.");
    await run(async () => {
      await rememberGuest();
      const { error: e } = await createClient().auth.signInWithPassword({ email: trimmed, password });
      if (e && e.code === "invalid_credentials" && auth.pendingEmail === trimmed) {
        return setError(
          `You haven't confirmed ${trimmed} yet. Open the link we emailed you to finish creating your account, or choose “Create account” to resend it.`,
        );
      }
      if (e) return setError(friendlyAuthError(e, "login"));
      track("login_completed", { method: "password" });
      router.push(next);
    });
  }

  async function onEmailLink() {
    if (!validEmail(trimmed)) return setError("Enter your email above first.");
    await run(async () => {
      await rememberGuest();
      const { error: e } = await createClient().auth.signInWithOtp({
        email: trimmed,
        options: { emailRedirectTo: callbackUrl(next), shouldCreateUser: false },
      });
      if (e) return setError(friendlyAuthError(e, "link"));
      setSent(`We've emailed a log-in link to ${trimmed}. Open it on this device.`);
    });
  }

  async function onResend(pending: string) {
    await run(async () => {
      const { error: e } = await createClient().auth.resend({
        type: "email_change",
        email: pending,
        options: { emailRedirectTo: callbackUrl(next) },
      });
      if (e) return setError(friendlyAuthError(e, "create"));
      setSent(`We've sent the confirmation link to ${pending} again. It can take a minute; check your spam folder too.`);
    });
  }

  async function onForgot() {
    if (!validEmail(trimmed)) return setError("Please enter a valid email address.");
    await run(async () => {
      await rememberGuest();
      const { error: e } = await createClient().auth.resetPasswordForEmail(trimmed, {
        redirectTo: callbackUrl("/account?reset=1"),
      });
      if (e) return setError(friendlyAuthError(e, "forgot"));
      setSent(`If ${trimmed} has an account, we've sent a link to choose a new password.`);
    });
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "create") void onCreate();
    else if (mode === "login") void onLogin();
    else void onForgot();
  }

  const tabs: { mode: AuthMode; label: string }[] = [
    { mode: "create", label: "Create account" },
    { mode: "login", label: "Log in" },
  ];

  return (
    <div className="space-y-5">
      {mode !== "forgot" && (
        <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-full border bg-secondary/60 p-1">
          {tabs.map((t) => (
            <button
              key={t.mode}
              type="button"
              role="tab"
              aria-selected={mode === t.mode}
              onClick={() => switchTo(t.mode)}
              className={cn(
                "h-10 rounded-full text-sm font-medium transition-all duration-300 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                mode === t.mode ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {!sent && mode === "create" && auth.pendingEmail && (
        <div className="space-y-3">
          <Notice>
            Your account is almost ready. We sent a confirmation link to <strong>{auth.pendingEmail}</strong>. Open it
            to finish. Until then you can keep practising as a guest.
          </Notice>
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => onResend(auth.pendingEmail!)}>
            {busy ? "Sending…" : "Resend the email"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">Wrong address? Enter a different one below.</p>
        </div>
      )}

      {sent ? (
        <div className="space-y-3">
          <Notice tone="success">{sent}</Notice>
          <button type="button" onClick={() => setSent(null)} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {mode === "forgot" && (
            <p className="text-sm text-muted-foreground">Enter your email and we&apos;ll send you a link to choose a new password.</p>
          )}
          {mode === "create" && !compact && (
            <p className="text-sm text-muted-foreground">
              Everything you&apos;ve written as a guest stays with you. Come back to it on any device.
            </p>
          )}
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          {mode !== "forgot" && (
            <PasswordField
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete={mode === "create" ? "new-password" : "current-password"}
              hint={mode === "create" ? `At least ${PASSWORD_MIN} characters.` : undefined}
            />
          )}
          {error && <Notice>{error}</Notice>}
          <Button type="submit" size="lg" className="h-12 w-full" disabled={busy}>
            {busy
              ? "One moment…"
              : mode === "create"
                ? "Create my account"
                : mode === "login"
                  ? "Log in"
                  : "Send reset link"}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
            {mode === "login" && (
              <>
                <button type="button" onClick={onEmailLink} disabled={busy} className="min-h-11 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                  Email me a log-in link instead
                </button>
                <button type="button" onClick={() => switchTo("forgot")} className="min-h-11 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                  Forgot password?
                </button>
              </>
            )}
            {mode === "forgot" && (
              <button type="button" onClick={() => switchTo("login")} className="min-h-11 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                Back to log in
              </button>
            )}
          </div>
          {mode === "login" && (
            <p className="text-xs text-muted-foreground">
              Logging in switches this device to your saved account. Answers you wrote here as a guest move into it.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
