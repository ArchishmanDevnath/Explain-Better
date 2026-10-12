"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthState = {
  status: "loading" | "ready" | "error";
  userId: string | null;
  isAnonymous: boolean;
  email: string | null;
  /** Why the guest session failed (e.g. "anonymous_provider_disabled", "session_timeout"). */
  errorCode?: string;
};

const SESSION_TIMEOUT_MS = 15_000;

const EMPTY: AuthState = { status: "loading", userId: null, isAnonymous: true, email: null };

const AuthContext = createContext<AuthState & { retry: () => void }>({
  ...EMPTY,
  retry: () => {},
});

function fromUser(user: User | null): AuthState {
  if (!user) return { ...EMPTY, status: "error" };
  return {
    status: "ready",
    userId: user.id,
    isAnonymous: user.is_anonymous ?? !user.email,
    email: user.email ?? null,
  };
}

/** Signs people in anonymously on their first visit. No login screen. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(EMPTY);
  const [attempt, setAttempt] = useState(0);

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
      if (event === "SIGNED_OUT") setState(EMPTY);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState(EMPTY);
    setAttempt((n) => n + 1);
  }, []);

  return <AuthContext.Provider value={{ ...state, retry }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
