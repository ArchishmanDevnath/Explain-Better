"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { claimGuestAnswers } from "@/lib/guest-merge";
import { createClient } from "@/lib/supabase/client";

type AuthState = {
  status: "loading" | "ready" | "error";
  userId: string | null;
  isAnonymous: boolean;
  email: string | null;
  /** An email the person has asked to use but not confirmed yet (account not finished). */
  pendingEmail: string | null;
  /** Why the guest session failed (e.g. "anonymous_provider_disabled", "session_timeout"). */
  errorCode?: string;
};

type AuthContextValue = AuthState & {
  retry: () => void;
  /** Ends this device's session, then starts a fresh guest session. */
  signOut: () => Promise<void>;
};

const SESSION_TIMEOUT_MS = 15_000;

const EMPTY: AuthState = { status: "loading", userId: null, isAnonymous: true, email: null, pendingEmail: null };

const AuthContext = createContext<AuthContextValue>({
  ...EMPTY,
  retry: () => {},
  signOut: async () => {},
});

function fromUser(user: User | null): AuthState {
  if (!user) return { ...EMPTY, status: "error" };
  return {
    status: "ready",
    userId: user.id,
    isAnonymous: user.is_anonymous ?? !user.email,
    email: user.email ?? null,
    pendingEmail: user.new_email ?? null,
  };
}

/** Signs people in anonymously on their first visit. No login screen. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(EMPTY);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setState(EMPTY);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    async function startSession(): Promise<User | null> {
      const { data } = await supabase.auth.getUser();
      if (data.user) return data.user;
      const { data: signIn, error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      return signIn.user;
    }
    async function ensureSession() {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject({ code: "session_timeout" }), SESSION_TIMEOUT_MS);
      });
      try {
        const user = await Promise.race([startSession(), timeout]);
        if (!cancelled) setState(fromUser(user));
      } catch (err) {
        const e = (err ?? {}) as { code?: string; status?: number };
        if (process.env.NODE_ENV === "development") {
          console.error("[auth] guest session failed:", e.code ?? "unknown", e.status ?? "");
        }
        if (!cancelled) setState({ ...EMPTY, status: "error", errorCode: e.code ?? "unknown" });
      } finally {
        clearTimeout(timer);
      }
    }
    ensureSession();
    // Keep in sync after email confirmation, log in or sign out.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "USER_UPDATED" || event === "SIGNED_IN") setState(fromUser(session?.user ?? null));
      // Signed out (here or in another tab): start a fresh guest session so the app keeps working.
      if (event === "SIGNED_OUT") retry();
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [attempt, retry]);

  // After logging in to a saved account, move answers written as a guest on this device into it.
  useEffect(() => {
    if (state.status === "ready" && !state.isAnonymous) void claimGuestAnswers();
  }, [state.status, state.isAnonymous, state.userId]);

  const signOut = useCallback(async () => {
    // On success the SIGNED_OUT event starts the new guest session (calling retry here too
    // would create a second, orphaned guest).
    try {
      const { error } = await createClient().auth.signOut({ scope: "local" });
      if (error) retry();
    } catch {
      retry();
    }
  }, [retry]);

  return <AuthContext.Provider value={{ ...state, retry, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
