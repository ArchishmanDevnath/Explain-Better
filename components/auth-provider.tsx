"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthState = { status: "loading" | "ready" | "error"; userId: string | null };

const AuthContext = createContext<AuthState & { retry: () => void }>({
  status: "loading",
  userId: null,
  retry: () => {},
});

/** Signs people in anonymously on their first visit. No login screen. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", userId: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function ensureSession() {
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getUser();
        let userId = data.user?.id ?? null;
        if (!userId) {
          const { data: signIn, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          userId = signIn.user?.id ?? null;
        }
        if (!cancelled) setState({ status: userId ? "ready" : "error", userId });
      } catch {
        if (!cancelled) setState({ status: "error", userId: null });
      }
    }
    ensureSession();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading", userId: null });
    setAttempt((n) => n + 1);
  }, []);

  return <AuthContext.Provider value={{ ...state, retry }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
