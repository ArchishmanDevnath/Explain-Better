import type { Band } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Theme tokens for each band (defined for light and dark in globals.css). */
export const BAND_TONE: Record<Band, { chip: string; text: string; stroke: string }> = {
  Clear: { chip: "bg-band-clear text-band-clear-foreground", text: "text-band-clear-foreground", stroke: "stroke-band-clear-foreground" },
  "Mostly clear": {
    chip: "bg-band-mostly text-band-mostly-foreground",
    text: "text-band-mostly-foreground",
    stroke: "stroke-band-mostly-foreground",
  },
  "Needs work": { chip: "bg-band-needs text-band-needs-foreground", text: "text-band-needs-foreground", stroke: "stroke-band-needs-foreground" },
};

export function BandChip({ band, className }: { band: Band; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium", BAND_TONE[band].chip, className)}>
      {band}
    </span>
  );
}
