import { Compass } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md animate-rise space-y-5 py-10 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <Compass aria-hidden="true" className="size-7" />
      </span>
      <h1 className="font-display text-3xl font-semibold tracking-tight">We couldn&apos;t find that page</h1>
      <p className="text-muted-foreground">The link may be old, or the page has moved.</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link href="/" className={buttonVariants()}>
          Go to today&apos;s challenge
        </Link>
        <Link href="/challenges" className={buttonVariants({ variant: "outline" })}>
          Browse challenges
        </Link>
      </div>
    </div>
  );
}
