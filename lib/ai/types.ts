// Provider-neutral AI interface. Nothing outside lib/ai/providers/ should
// know which AI company is behind it.

export type AIModelRole = "feedback" | "fast";

export type AIErrorCode =
  | "missing_key" // API key not configured
  | "bad_config" // provider or model not configured
  | "timeout"
  | "rate_limited" // 429, short-term: worth one retry
  | "quota_exhausted" // 429 with a daily or zero quota: retrying will not help
  | "safety_block"
  | "empty_response"
  | "truncated" // output hit the token limit
  | "invalid_output" // JSON or content checks failed
  | "provider_error"; // anything else

export interface AICallLog {
  kind: string;
  model: string | null;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  success: boolean;
  error: AIErrorCode | null;
}

export interface StructuredRequest {
  kind: string; // label for logging, e.g. "feedback"
  role: AIModelRole;
  system: string;
  user: string;
  jsonSchema: Record<string, unknown>;
  /** Optional absolute deadline (ms since epoch) shared across several calls. */
  deadline?: number;
}

export type StructuredResult =
  | { ok: true; text: string; calls: AICallLog[]; /** The model that actually answered. */ model: string }
  | { ok: false; error: AIErrorCode; calls: AICallLog[] };

export interface AIProvider {
  readonly name: string;
  /** Model ID used for a role, or null if not configured. */
  modelFor(role: AIModelRole): string | null;
  /** Ask for JSON matching jsonSchema. Never throws. */
  generateStructured(req: StructuredRequest): Promise<StructuredResult>;
}
