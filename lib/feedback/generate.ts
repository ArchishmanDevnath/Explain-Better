import { getAIProvider } from "@/lib/ai";
import { AI_SETTINGS } from "@/lib/ai/config";
import type { AICallLog, AIErrorCode, AIProvider } from "@/lib/ai/types";
import type { Band } from "@/lib/constants";
import { METRICS, type MetricName } from "@/lib/generated/rubric";
import { buildSystemPrompt, buildUserMessage, PROMPT_VERSION, type FeedbackInput } from "./prompt";
import { quoteAppearsIn } from "./quotes";
import {
  FEEDBACK_JSON_SCHEMA,
  FEEDBACK_REVISION_JSON_SCHEMA,
  FeedbackOutputSchema,
  FeedbackRevisionOutputSchema,
  type FeedbackOutput,
  type RevisionNote,
} from "./schema";
import { bandFor, computeOverall } from "@/lib/scoring";

export interface FeedbackResult {
  scores: Record<MetricName, number>;
  justifications: Record<MetricName, string>;
  overall: number;
  band: Band;
  strengths: string[];
  issues: FeedbackOutput["issues"];
  one_priority_fix: string;
  audience_fit_note: string;
  feedback_text: string;
  revision_note: RevisionNote | null;
}

export type GenerateFeedbackResult =
  | { ok: true; feedback: FeedbackResult; model: string; promptVersion: string; calls: AICallLog[] }
  | { ok: false; error: AIErrorCode; model: string | null; calls: AICallLog[] };

export interface GenerateFeedbackDeps {
  provider?: AIProvider;
  /** Don't start the retry if this much time has passed (keeps us under 60 s). */
  retryDeadlineMs?: number;
}

/** Errors worth one more try: the model answered, but badly. */
const RETRYABLE: AIErrorCode[] = ["invalid_output", "truncated", "empty_response"];

/**
 * Pure feedback generation: no database, no logging side effects.
 * Never throws and never invents scores; on failure it returns an error code.
 */
export async function generateFeedback(
  input: FeedbackInput,
  deps: GenerateFeedbackDeps = {},
): Promise<GenerateFeedbackResult> {
  const provider = deps.provider ?? getAIProvider();
  const retryDeadlineMs = deps.retryDeadlineMs ?? 30_000;
  const model = provider.modelFor("feedback");
  const system = buildSystemPrompt();
  const user = buildUserMessage(input);
  const started = Date.now();
  const calls: AICallLog[] = [];

  let lastError: AIErrorCode = "provider_error";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await provider.generateStructured({
      kind: attempt === 1 ? "feedback" : "feedback_retry",
      role: "feedback",
      system,
      user,
      jsonSchema: input.previous ? FEEDBACK_REVISION_JSON_SCHEMA : FEEDBACK_JSON_SCHEMA,
      // One shared deadline for the first try and the retry (route limit is 60s).
      deadline: started + AI_SETTINGS.totalBudgetMs,
    });
    calls.push(...result.calls);

    if (result.ok) {
      const parsed = parseFeedback(result.text, input.answer, Boolean(input.previous));
      if (parsed) {
        // Record the model that actually answered (may be the fallback).
        return { ok: true, feedback: parsed, model: result.model, promptVersion: PROMPT_VERSION, calls };
      }
      lastError = "invalid_output";
      // The provider call itself worked; record that the content was rejected.
      const last = calls[calls.length - 1];
      if (last) calls[calls.length - 1] = { ...last, success: false, error: "invalid_output" };
    } else {
      lastError = result.error;
    }

    const canRetry = RETRYABLE.includes(lastError) && Date.now() - started < retryDeadlineMs;
    if (!canRetry) break;
  }
  return { ok: false, error: lastError, model, calls };
}

/** Parse, validate and check quotes. Returns null if anything is off. */
export function parseFeedback(
  text: string,
  answer: string,
  isRevision = false,
): FeedbackResult | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = (isRevision ? FeedbackRevisionOutputSchema : FeedbackOutputSchema).safeParse(json);
  if (!parsed.success) return null;
  const out = parsed.data;

  if (!out.issues.every((issue) => quoteAppearsIn(answer, issue.quote))) return null;

  const scores = Object.fromEntries(METRICS.map((m) => [m, out.metrics[m].score])) as Record<
    MetricName,
    number
  >;
  const justifications = Object.fromEntries(
    METRICS.map((m) => [m, out.metrics[m].justification]),
  ) as Record<MetricName, string>;
  const overall = computeOverall(scores);

  return {
    scores,
    justifications,
    overall,
    band: bandFor(overall),
    strengths: out.strengths,
    issues: out.issues,
    one_priority_fix: out.one_priority_fix,
    audience_fit_note: out.audience_fit_note,
    feedback_text: out.feedback_text,
    revision_note: "revision_note" in out ? (out.revision_note as RevisionNote) : null,
  };
}
