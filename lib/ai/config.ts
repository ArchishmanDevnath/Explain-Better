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
};
