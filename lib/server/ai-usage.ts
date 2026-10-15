import type { SupabaseClient } from "@supabase/supabase-js";
import type { AICallLog } from "@/lib/ai/types";
import { startOfAppDayIso } from "@/lib/scoring";

function intFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export type LimitResult = "ok" | "daily_limit" | "high_demand";

export interface UsageCounts {
  /** Successful AI results for this person today. */
  userSuccesses: number;
  /** Successful AI results from this network (IP hash) today. */
  ipSuccesses: number;
  /** Successful calls plus quota-type refusals (rate_limited, quota_exhausted) today. */
  globalUsed: number;
}

export interface UsageLimits {
  userLimit: number;
  ipLimit: number;
  globalCap: number;
}

export function limitsFromEnv(): UsageLimits {
  return {
    userLimit: intFromEnv("AI_USER_DAILY_LIMIT", 10),
    ipLimit: intFromEnv("AI_IP_DAILY_LIMIT", 30),
    globalCap: intFromEnv("AI_GLOBAL_DAILY_CAP", 150),
  };
}

/**
 * Pure decision. Failed or retried calls never use up a person's allowance;
 * only quota-type refusals count toward the global cap besides successes.
 */
export function decideLimit(counts: UsageCounts, limits: UsageLimits): LimitResult {
  if (counts.globalUsed >= limits.globalCap) return "high_demand";
  if (counts.userSuccesses >= limits.userLimit) return "daily_limit";
  // People on one network share an IP, so this limit is looser than the per-user one.
  if (counts.ipSuccesses >= limits.ipLimit) return "daily_limit";
  return "ok";
}

export async function checkAiLimits(
  admin: SupabaseClient,
  userId: string,
  ipHash: string | null,
): Promise<LimitResult> {
  const since = startOfAppDayIso();
  const successes = () =>
    admin
      .from("ai_calls")
      .select("id", { count: "exact", head: true })
      .eq("success", true)
      .gte("created_at", since);

  const [globalRes, userRes, ipRes] = await Promise.all([
    admin
      .from("ai_calls")
      .select("id", { count: "exact", head: true })
      .or("success.eq.true,error.in.(rate_limited,quota_exhausted)")
      .gte("created_at", since),
    successes().eq("user_id", userId),
    ipHash ? successes().eq("ip_hash", ipHash) : Promise.resolve({ count: 0, error: null }),
  ]);
  if (globalRes.error || userRes.error || ipRes.error) throw new Error("Could not read AI usage");
  return decideLimit(
    {
      userSuccesses: userRes.count ?? 0,
      ipSuccesses: ipRes.count ?? 0,
      globalUsed: globalRes.count ?? 0,
    },
    limitsFromEnv(),
  );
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
