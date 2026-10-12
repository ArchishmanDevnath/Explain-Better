import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { AuthProvider } from "@/components/auth-provider";
import { PostHogProvider } from "@/components/posthog-provider";
import { ProWaitlist } from "@/components/small-forms";
import "./globals.css";

const geist = Geist({ variable: "--font-sans", subsets: ["latin"] });

const description = "Practise explaining ideas clearly. Write, get honest feedback, revise, and see the difference.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "Explain Better", template: "%s · Explain Better" },
  description,
  openGraph: {
    title: "Explain Better",
    description,
    siteName: "Explain Better",
    type: "website",
    url: "/",
  },
  twitter: { card: "summary", title: "Explain Better", description },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f6f6a" };

const navLink =
  "rounded text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default function RootLayout({ children }: LayoutProps<"/">) {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <AuthProvider>
          <PostHogProvider>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded focus:bg-card focus:px-3 focus:py-2"
            >
              Skip to content
            </a>
            <header className="border-b bg-background/80">
              <nav
                aria-label="Main"
                className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-4 px-4"
              >
                <Link href="/" className="rounded font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  Explain Better
                </Link>
                <div className="flex gap-4">
                  <Link href="/challenges" className={navLink}>
                    Challenges
                  </Link>
                  <Link href="/progress" className={navLink}>
                    Progress
                  </Link>
                </div>
              </nav>
            </header>
            <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
              {children}
            </main>
            <footer className="mx-auto w-full max-w-2xl space-y-4 border-t px-4 py-6 text-xs text-muted-foreground">
              <ProWaitlist compact />
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {contact && (
                  <a href={`mailto:${contact}?subject=Explain%20Better%20feedback`} className={navLink}>
                    Send feedback ({contact})
                  </a>
                )}
                <Link href="/why" className={navLink}>
                  Why bother?
                </Link>
                <Link href="/privacy" className={navLink}>
                  Privacy
                </Link>
                <Link href="/terms" className={navLink}>
                  Terms
                </Link>
              </div>
            </footer>
          </PostHogProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
