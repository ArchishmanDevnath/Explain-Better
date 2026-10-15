"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Light/dark theme: follows the system until the person picks one, then remembers it. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
