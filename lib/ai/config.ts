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
  // Per-request timeout. Two attempts must fit inside the route's 60 seconds.
  requestTimeoutMs: 25_000,
  // Wait before the single retry after a 429.
  rateLimitBackoffMs: 2_000,
  // Retries for brief server errors (500/503 "overloaded"): up to 3, about 1s, 2s, 4s apart.
  serverRetryMax: 3,
  serverBackoffMs: 1_000,
  // Hard ceiling for one request including all retries and waits (route limit is 60s).
  totalBudgetMs: 50_000,
  // Do not start another attempt with less time than this left.
  minAttemptMs: 5_000,
};
