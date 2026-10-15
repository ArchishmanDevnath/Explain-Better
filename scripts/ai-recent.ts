// Shows the most recent AI calls and today's error counts. No user text exists
// in ai_calls, so nothing private can be printed.
// Usage: npm run ai:recent
import { createAdminClient } from "@/lib/supabase/admin";
import { startOfAppDayIso } from "@/lib/scoring";

async function main() {
  const admin = createAdminClient();
  const { data: recent, error } = await admin
    .from("ai_calls")
    .select("created_at, kind, model, success, error, latency_ms")
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw new Error(`Could not read ai_calls (${error.code})`);

  console.log("Last 40 AI calls (newest first):");
  for (const r of recent ?? []) {
    console.log(
      [
        r.created_at.slice(0, 19).replace("T", " "),
        String(r.kind).padEnd(14),
        String(r.model ?? "-").padEnd(24),
        r.success ? "ok   " : "FAIL ",
        String(r.error ?? "").padEnd(16),
        `${r.latency_ms ?? "-"}ms`,
      ].join("  "),
    );
  }

  const { data: today, error: todayError } = await admin
    .from("ai_calls")
    .select("success, error")
    .gte("created_at", startOfAppDayIso())
    .limit(10_000);
  if (todayError) throw new Error(`Could not read today's ai_calls (${todayError.code})`);
  const counts: Record<string, number> = {};
  for (const r of today ?? []) {
    const key = r.success ? "success" : (r.error ?? "unknown_error");
    counts[key] = (counts[key] ?? 0) + 1;
  }
  console.log("\nToday (India time) by outcome:");
  for (const [key, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${key.padEnd(18)} ${n}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Unexpected error");
  process.exit(1);
});
