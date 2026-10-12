import type { SupabaseClient } from "@supabase/supabase-js";
import type { AICallLog } from "@/lib/ai/types";
import { startOfAppDayIso } from "@/lib/scoring";

function intFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export type LimitResult = "ok" | "daily_limit" | "high_demand";

/** Kinds that count toward personal limits: first tries only (retries are on us). */
const COUNTED_KINDS = ["feedback", "model_answer"];

/**
 * Per-user and per-IP limits count first tries of feedback and model answers.
 * The global cap counts every call, because every call uses quota.
 */
export async function checkAiLimits(
  admin: SupabaseClient,
  userId: string,
  ipHash: string | null,
): Promise<LimitResult> {
  const since = startOfAppDayIso();
  const userLimit = intFromEnv("AI_USER_DAILY_LIMIT", 10);
  const ipLimit = intFromEnv("AI_IP_DAILY_LIMIT", 30);
  const globalCap = intFromEnv("AI_GLOBAL_DAILY_CAP", 150);
  const counted = () =>
    admin
      .from("ai_calls")
      .select("id", { count: "exact", head: true })
      .in("kind", COUNTED_KINDS)
      .gte("created_at", since);

  const [globalRes, userRes, ipRes] = await Promise.all([
    admin.from("ai_calls").select("id", { count: "exact", head: true }).gte("created_at", since),
    counted().eq("user_id", userId),
    ipHash ? counted().eq("ip_hash", ipHash) : Promise.resolve({ count: 0, error: null }),
  ]);
  if (globalRes.error || userRes.error || ipRes.error) throw new Error("Could not read AI usage");
  if ((globalRes.count ?? 0) >= globalCap) return "high_demand";
  if ((userRes.count ?? 0) >= userLimit) return "daily_limit";
  // People on the same network share an IP, so this limit is looser than the per-user one.
  if ((ipRes.count ?? 0) >= ipLimit) return "daily_limit";
  return "ok";
}

/** Logs AI calls. Never stores user text, prompts or keys. */
export async function logAiCalls(
  admin: SupabaseClient,
  calls: AICallLog[],
  userId: string,
  ipHash: string | null,
) {
  if (calls.length === 0) return;
  const { error } = await admin.from("ai_calls").insert(
    calls.map((c) => ({
      user_id: userId,
      ip_hash: ipHash,
      kind: c.kind,
      model: c.model,
      latency_ms: c.latencyMs,
      input_tokens: c.inputTokens,
      output_tokens: c.outputTokens,
      success: c.success,
      error: c.error,
    })),
  );
  if (error) console.error("[ai_calls] log insert failed");
}
