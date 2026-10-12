// The ONLY file that talks to Google's Gemini SDK.
// Server-only: it reads GEMINI_API_KEY from the environment.
import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentConfig,
  type GenerateContentParameters,
} from "@google/genai";
import { AI_SETTINGS, type ThinkingLevelSetting } from "@/lib/ai/config";
import type {
  AICallLog,
  AIErrorCode,
  AIModelRole,
  AIProvider,
  StructuredRequest,
  StructuredResult,
} from "@/lib/ai/types";

/** The parts of a Gemini response we rely on. */
export interface GeminiResponseLike {
  text?: string;
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

export interface GeminiClientLike {
  models: {
    generateContent(params: GenerateContentParameters): Promise<GeminiResponseLike>;
  };
}

type Env = Record<string, string | undefined>;

export interface GeminiProviderOptions {
  env?: Env;
  client?: GeminiClientLike; // injected in tests
  settings?: Partial<typeof AI_SETTINGS>;
  sleep?: (ms: number) => Promise<void>;
}

const THINKING_LEVELS: Record<ThinkingLevelSetting, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

const SAFETY_FINISH_REASONS = new Set([
  "SAFETY",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "RECITATION",
]);

class TimeoutError extends Error {}

export function createGeminiProvider(options: GeminiProviderOptions = {}): AIProvider {
  const env = options.env ?? process.env;
  const settings = { ...AI_SETTINGS, ...options.settings };
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let client = options.client;

  function modelFor(role: AIModelRole): string | null {
    const feedback = env.AI_FEEDBACK_MODEL?.trim() || null;
    if (role === "fast") return env.AI_FAST_MODEL?.trim() || feedback;
    return feedback;
  }

  function getClient(): GeminiClientLike | null {
    if (client) return client;
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;
    // SDK retries are off: we do our own single, short retry on 429.
    client = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
    return client;
  }

  async function callOnce(
    model: string,
    req: StructuredRequest,
  ): Promise<{ log: AICallLog; text?: string; status?: number }> {
    const started = Date.now();
    const config: GenerateContentConfig = {
      systemInstruction: req.system,
      responseMimeType: "application/json",
      responseJsonSchema: req.jsonSchema,
      maxOutputTokens: settings.maxOutputTokens,
    };
    Object.assign(config, thinkingConfigFor(model, settings));

    const controller = new AbortController();
    config.abortSignal = controller.signal;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TimeoutError());
      }, settings.requestTimeoutMs);
    });

    const log = (error: AIErrorCode | null, response?: GeminiResponseLike): AICallLog => {
      const usage = response?.usageMetadata;
      const output =
        usage?.candidatesTokenCount != null || usage?.thoughtsTokenCount != null
          ? (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0)
          : null;
      return {
        kind: req.kind,
        model,
        latencyMs: Date.now() - started,
        inputTokens: usage?.promptTokenCount ?? null,
        outputTokens: output,
        success: error === null,
        error,
      };
    };

    try {
      const response = await Promise.race([
        getClient()!.models.generateContent({ model, contents: req.user, config }),
        timeout,
      ]);
      if (response.promptFeedback?.blockReason) return { log: log("safety_block", response) };
      const finish = response.candidates?.[0]?.finishReason;
      if (finish && SAFETY_FINISH_REASONS.has(finish)) return { log: log("safety_block", response) };
      if (finish === "MAX_TOKENS") return { log: log("truncated", response) };
      const text = response.text?.trim();
      if (!text) return { log: log("empty_response", response) };
      return { log: log(null, response), text };
    } catch (err) {
      if (err instanceof TimeoutError) return { log: log("timeout") };
      const { code, status } = classifyError(err);
      // Server log only: status and code, never the prompt or the key.
      console.error(`[ai:gemini] ${req.kind} failed: ${code}${status ? ` (HTTP ${status})` : ""}`);
      return { log: log(code), status };
    } finally {
      clearTimeout(timer);
    }
  }

  async function generateStructured(req: StructuredRequest): Promise<StructuredResult> {
    const provider = (env.AI_PROVIDER?.trim() || "gemini").toLowerCase();
    const model = modelFor(req.role);
    if (provider !== "gemini" || !model) {
      console.error("[ai:gemini] not configured: set AI_PROVIDER=gemini and AI_FEEDBACK_MODEL");
      return { ok: false, error: "bad_config", calls: [] };
    }
    if (!getClient()) {
      console.error("[ai:gemini] GEMINI_API_KEY is missing");
      return { ok: false, error: "missing_key", calls: [] };
    }

    const calls: AICallLog[] = [];
    let result = await callOnce(model, req);
    calls.push(result.log);
    if (result.log.error === "rate_limited") {
      await sleep(settings.rateLimitBackoffMs);
      result = await callOnce(model, req);
      calls.push(result.log);
    }
    if (result.text !== undefined) return { ok: true, text: result.text, calls };
    return { ok: false, error: result.log.error ?? "provider_error", calls };
  }

  return { name: "gemini", modelFor, generateStructured };
}

/** "gemini-3.8-flash" -> 3.8, "gemini-2.5-flash" -> 2.5, aliases like "gemini-flash-latest" -> null */
function geminiVersion(model: string): number | null {
  const match = /^(?:models\/)?gemini-(\d+(?:\.\d+)?)/.exec(model);
  return match ? Number(match[1]) : null;
}

/**
 * Gemini 3+ uses thinkingLevel and the default temperature (no thinkingBudget).
 * Gemini 2.5 uses thinkingBudget. Mixing the two makes the API reject the request.
 */
export function thinkingConfigFor(
  model: string,
  settings: typeof AI_SETTINGS,
): Pick<GenerateContentConfig, "thinkingConfig" | "temperature"> {
  const version = geminiVersion(model);
  if (version !== null && version >= 3) {
    return settings.thinkingLevel
      ? { thinkingConfig: { thinkingLevel: THINKING_LEVELS[settings.thinkingLevel] } }
      : {};
  }
  const out: Pick<GenerateContentConfig, "thinkingConfig" | "temperature"> = {};
  if (settings.temperature !== undefined) out.temperature = settings.temperature;
  if (version !== null && version >= 2.5 && settings.thinkingBudget25 !== undefined) {
    out.thinkingConfig = { thinkingBudget: settings.thinkingBudget25 };
  }
  return out;
}

function classifyError(err: unknown): { code: AIErrorCode; status?: number } {
  const status =
    typeof err === "object" && err !== null && "status" in err && typeof err.status === "number"
      ? err.status
      : undefined;
  const message = err instanceof Error ? err.message : String(err);
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return { code: "timeout", status };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
    const daily = /limit: 0(?![0-9])|PerDay|per day|daily/i.test(message);
    return { code: daily ? "quota_exhausted" : "rate_limited", status };
  }
  if (status === 401 || status === 403 || /API key/i.test(message)) {
    return { code: "missing_key", status };
  }
  if (status === 404) return { code: "bad_config", status };
  if (status === 408 || status === 504 || /DEADLINE_EXCEEDED/i.test(message)) {
    return { code: "timeout", status };
  }
  return { code: "provider_error", status };
}
