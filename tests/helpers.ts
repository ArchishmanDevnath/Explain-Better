import type { GeminiClientLike, GeminiResponseLike } from "@/lib/ai/providers/gemini";
import type { AICallLog, AIProvider, StructuredRequest, StructuredResult } from "@/lib/ai/types";
import { METRICS } from "@/lib/generated/rubric";

export const ANSWER =
  "Imagine a pizza party where everyone suddenly gets twice as many tickets, but there is still only one pizza. Each slice now costs more tickets. That is inflation: the same stuff, more tickets chasing it.";

export const INPUT = {
  challengePrompt: "Explain inflation to a 10-year-old using a pizza party.",
  audience: "10-year-old",
  answer: ANSWER,
};

/** A well-formed model output for ANSWER. Override parts to break it. */
export function validOutput(overrides: Record<string, unknown> = {}) {
  return {
    metrics: Object.fromEntries(
      METRICS.map((m) => [m, { justification: `Reason for ${m}.`, score: 4 }]),
    ) as Record<string, { justification: string; score: number }>,
    strengths: ["Uses a pizza party the child already knows."],
    issues: [
      {
        metric: "Sufficiency",
        quote: "Each slice now costs more tickets.",
        problem: "It doesn't say why more tickets push the price up.",
        fix: "Add one sentence on why the pizza maker asks for more tickets.",
      },
    ],
    one_priority_fix: "Explain why more tickets make each slice cost more.",
    audience_fit_note: "Well pitched for a 10-year-old.",
    feedback_text: "Clear picture. Good audience choice. One gap remains.",
    ...overrides,
  };
}

const okCall: AICallLog = {
  kind: "feedback",
  model: "fake-model",
  latencyMs: 1,
  inputTokens: 1,
  outputTokens: 1,
  success: true,
  error: null,
};

export function okText(value: unknown): StructuredResult {
  return {
    ok: true,
    model: "fake-model",
    text: typeof value === "string" ? value : JSON.stringify(value),
    calls: [okCall],
  };
}

export function failed(error: Extract<StructuredResult, { ok: false }>["error"]): StructuredResult {
  return { ok: false, error, calls: [{ ...okCall, success: false, error }] };
}

/** Fake provider: returns queued results in order and records each request. */
export function fakeProvider(results: StructuredResult[]) {
  const requests: StructuredRequest[] = [];
  const provider: AIProvider = {
    name: "fake",
    modelFor: () => "fake-model",
    async generateStructured(req) {
      requests.push(req);
      const next = results.shift();
      if (!next) throw new Error("fakeProvider: no more queued results");
      return next;
    },
  };
  return { provider, requests };
}

type FakeStep = GeminiResponseLike | Error | "hang";

/**
 * Fake Gemini client: each call takes the next step. A response is returned,
 * an Error is thrown, and "hang" never resolves (until aborted).
 */
export function fakeGeminiClient(steps: FakeStep[]) {
  let calls = 0;
  const client: GeminiClientLike = {
    models: {
      generateContent(params) {
        calls++;
        const step = steps.shift();
        if (step === undefined) return Promise.reject(new Error("fakeGeminiClient: no more steps"));
        if (step === "hang") {
          return new Promise((_, reject) => {
            params.config?.abortSignal?.addEventListener("abort", () =>
              reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
            );
          });
        }
        if (step instanceof Error) return Promise.reject(step);
        return Promise.resolve(step);
      },
    },
  };
  return { client, callCount: () => calls };
}

/** An error shaped like the SDK's ApiError (it has an HTTP status). */
export function httpError(status: number, message = "error"): Error {
  return Object.assign(new Error(message), { status });
}

export const GEMINI_ENV = {
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: "test-key-not-real",
  AI_FEEDBACK_MODEL: "test-model",
};

export const STRUCTURED_REQUEST: StructuredRequest = {
  kind: "feedback",
  role: "feedback",
  system: "system",
  user: "user",
  jsonSchema: { type: "object" },
};
