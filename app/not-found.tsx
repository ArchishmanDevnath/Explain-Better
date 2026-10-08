import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="space-y-4 text-center">
      <h1 className="text-xl font-semibold">We couldn&apos;t find that page</h1>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Go to today&apos;s challenge
      </Link>
    </div>
  );
}
