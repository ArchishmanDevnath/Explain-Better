"use client";

import { Home, LayoutDashboard, Library, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

/** Thumb-friendly tab bar for phones. Hidden from the sm breakpoint up (the header has the links). */
export function MobileNav() {
  const pathname = usePathname();
  const auth = useAuth();
  const signedIn = auth.status === "ready" && !auth.isAnonymous;
  const tabs = [
    { href: "/", label: "Home", icon: Home, active: pathname === "/" },
    {
      href: "/challenges",
      label: "Challenges",
      icon: Library,
      active: pathname.startsWith("/challenge"),
    },
    { href: "/progress", label: "Dashboard", icon: LayoutDashboard, active: pathname.startsWith("/progress") },
    {
      href: signedIn ? "/account" : "/account?mode=login",
      label: signedIn ? "Account" : "Sign in",
      icon: UserRound,
      active: pathname.startsWith("/account"),
    },
  ];

  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 rounded-[1.75rem] border bg-card/80 p-1.5 shadow-lifted backdrop-blur-xl sm:hidden"
    >
      <ul className="grid grid-cols-4">
        {tabs.map((t) => (
          <li key={t.label}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cn(
                "press relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                t.active ? "text-primary" : "text-muted-foreground",
              )}
            >
              {t.active && <span aria-hidden="true" className="tab-pill absolute inset-0 rounded-2xl bg-accent" />}
              <t.icon aria-hidden="true" className={cn("relative size-5 transition-transform duration-300", t.active && "-translate-y-0.5 scale-110")} />
              <span className="relative">{t.label}</span>
              {t.active && <span aria-hidden="true" className="absolute top-1 size-1 rounded-full bg-ring" />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
