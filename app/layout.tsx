import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { AuthProvider } from "@/components/auth-provider";
import "./globals.css";

const geist = Geist({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Explain Better",
  description: "Practise explaining ideas clearly. Write, get feedback, revise.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <header className="border-b bg-background/80">
            <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
              <Link href="/" className="font-semibold tracking-tight">
                Explain Better
              </Link>
              <Link href="/challenges" className="text-sm text-muted-foreground hover:text-foreground">
                Challenges
              </Link>
            </div>
          </header>
          <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">{children}</main>
          <footer className="mx-auto w-full max-w-2xl px-4 py-6 text-xs text-muted-foreground">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
