"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthForms } from "@/components/account/auth-forms";
import { useAuth } from "@/components/auth-provider";
import { track } from "@/lib/analytics";

const DISMISS_KEY = "eb:save-card-dismissed";

function readDismissed(): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Soft, dismissible card inviting guests to create an account (or log in). */
export function SaveProgressCard({ context, dismissible = true }: { context: string; dismissible?: boolean }) {
  const auth = useAuth();
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(readDismissed);

  const visible = auth.status === "ready" && auth.isAnonymous && !(dismissible && dismissed);

  useEffect(() => {
    if (visible) track("signup_prompted", { context });
  }, [visible, context]);

  if (!visible) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setDismissed(true);
  }

  return (
    <section className="animate-rise rounded-[2rem] border bg-card p-6 shadow-soft sm:p-8" aria-labelledby="save-progress-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="save-progress-title" className="font-display text-2xl font-semibold">
            Save your progress
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You&apos;re practising as a guest. Create a free account to keep your answers on any device.
          </p>
        </div>
        {dismissible && (
          <button
            type="button"
            onClick={dismiss}
            className="-mt-2 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Not now
          </button>
        )}
      </div>
      <div className="mt-5">
        <AuthForms compact next={pathname || "/progress"} />
      </div>
    </section>
  );
}
