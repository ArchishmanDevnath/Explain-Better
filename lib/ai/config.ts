// Tunable AI settings in one place. Model IDs come from env vars, never here.

export type ThinkingLevelSetting = "minimal" | "low" | "medium" | "high";

export const AI_SETTINGS = {
  // Leave undefined to use the model's default. Google recommends the default
  // (1.0) for Gemini 3 models; consistency comes from the rubric and tests.
  temperature: undefined as number | undefined,
  // Low thinking keeps latency down. Set to undefined to use the model default.
  thinkingLevel: "low" as ThinkingLevelSetting | undefined,
  // Gemini 2.5 only (it uses a token budget instead of a level). Never applied to Gemini 3+.
  thinkingBudget25: 1024 as number | undefined,
  // Thinking tokens count toward this limit, so keep it generous.
  maxOutputTokens: 8192,
  // Per-attempt timeout. Free-tier Gemini 3 Flash often needs 20-30s for full feedback,
  // and a timed-out call still counts against the daily quota, so don't cut it too short.
  requestTimeoutMs: 30_000,
  // Wait after a short 429 before moving to the fallback model.
  rateLimitBackoffMs: 2_000,
  // First wait (doubles each retry, plus jitter) after a brief server error (500/503/UNAVAILABLE).
  transientBackoffMs: 1_000,
  // Skip a model for this long after it was overloaded twice in a row or timed out.
  overloadCooldownMs: 60_000,
  // Skip a model for this long after its daily quota ran out (re-checked with one call after).
  quotaCooldownMs: 60 * 60_000,
  // Attempts allowed on the fallback model (AI_FALLBACK_MODEL) per request. 0 disables it.
  fallbackAttempts: 2,
  // Extra tries on the primary model after a brief server error.
  primaryRetries: 1,
  // Hard ceiling for one request including all retries and waits (route limit is 60s).
  totalBudgetMs: 52_000,
  // Do not start another attempt with less time than this left.
  minAttemptMs: 5_000,
};
