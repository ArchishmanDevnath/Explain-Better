import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import Link from "next/link";
import { AuthProvider } from "@/components/auth-provider";
import { Effects } from "@/components/fx";
import { MobileNav } from "@/components/mobile-nav";
import { PostHogProvider } from "@/components/posthog-provider";
import { SiteHeader } from "@/components/site-header";
import { ProWaitlist } from "@/components/small-forms";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const serif = Cormorant_Garamond({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
});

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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Matches --background in each theme (meta tags can't read CSS variables).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f6ef" },
    { media: "(prefers-color-scheme: dark)", color: "#161a2a" },
  ],
};

const navLink =
  "inline-flex min-h-11 items-center rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default function RootLayout({ children }: LayoutProps<"/">) {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <html lang="en" className={`${geist.variable} ${serif.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <ThemeProvider>
          <AuthProvider>
            <PostHogProvider>
              <a
                href="#main"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2.5 focus:shadow-lifted focus:ring-2 focus:ring-ring"
              >
                Skip to content
              </a>
              <div aria-hidden="true" className="scroll-progress" />
              <SiteHeader />
              <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-12">
                {children}
              </main>
              <footer className="border-t bg-secondary/40 pb-28 sm:pb-0">
                <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 text-xs text-muted-foreground sm:grid-cols-[1fr_auto] sm:items-end">
                  <div className="max-w-md">
                    <ProWaitlist compact />
                  </div>
                  <div className="flex flex-wrap gap-x-5">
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
                </div>
              </footer>
              <MobileNav />
              <Effects />
            </PostHogProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
