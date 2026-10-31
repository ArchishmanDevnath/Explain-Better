"use client";

import { Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useAuth } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const NAV = [
  { href: "/challenges", label: "Challenges" },
  { href: "/progress", label: "Dashboard" },
];

/** Both icons are always rendered; CSS picks one, so there is no hydration mismatch or flash. */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label="Switch between light and dark theme"
      title="Switch theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className={cn(
        "press relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        focusRing,
      )}
    >
      <Sun
        aria-hidden="true"
        className="size-[18px] rotate-0 scale-100 transition-transform duration-500 ease-out motion-reduce:transition-none dark:-rotate-90 dark:scale-0"
      />
      <Moon
        aria-hidden="true"
        className="absolute size-[18px] rotate-90 scale-0 transition-transform duration-500 ease-out motion-reduce:transition-none dark:rotate-0 dark:scale-100"
      />
    </button>
  );
}

/** Guests see "Sign in"; signed-in people see their initial. */
function AccountButton({ active }: { active: boolean }) {
  const auth = useAuth();
  const signedIn = auth.status === "ready" && !auth.isAnonymous;
  if (signedIn) {
    return (
      <Link
        href="/account"
        aria-label={`Your account (${auth.email ?? "signed in"})`}
        aria-current={active ? "page" : undefined}
        className={cn(
          "press relative ml-1 inline-flex size-10 items-center justify-center rounded-full border border-primary/40 bg-accent font-display text-lg font-semibold text-accent-foreground uppercase transition-shadow hover:shadow-lifted",
          focusRing,
        )}
      >
        {(auth.email ?? "?").slice(0, 1)}
        <span aria-hidden="true" className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-background bg-ring" />
      </Link>
    );
  }
  return (
    <Link
      href="/account?mode=login"
      aria-current={active ? "page" : undefined}
      className={cn(
        "press ml-1 inline-flex h-10 items-center rounded-full border border-primary/30 px-4 text-sm font-medium whitespace-nowrap max-[419px]:px-3 text-foreground transition-colors hover:border-primary hover:bg-accent",
        focusRing,
      )}
    >
      Sign in
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-md supports-[backdrop-filter]:bg-background/55">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
        <Link href="/" className={cn("flex items-center gap-2.5 rounded-lg py-2", focusRing)}>
          <span
            aria-hidden="true"
            className="logo-mark flex size-9 items-center justify-center rounded-full border border-primary/40 text-primary"
          >
            <svg viewBox="0 0 32 32" className="size-5" fill="none" stroke="currentColor">
              <path d="M8 11h11a5 5 0 0 1 0 10h-3l-5 4v-4H8z" strokeWidth="1.6" strokeLinejoin="round" />
              <circle cx="24.5" cy="7.5" r="1.6" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span className="font-display text-xl font-semibold tracking-tight">Explain Better</span>
        </Link>
        <div className="flex items-center gap-1">
          {/* Page links live in the bottom tab bar on phones. */}
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "nav-ink relative hidden h-11 items-center rounded-full px-3 text-sm transition-colors sm:inline-flex",
                  focusRing,
                  active ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <ThemeToggle />
          <span className="hidden sm:contents">
            <AccountButton active={pathname.startsWith("/account")} />
          </span>
        </div>
      </nav>
    </header>
  );
}
