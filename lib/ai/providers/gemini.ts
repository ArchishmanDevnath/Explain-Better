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
  now?: () => number; // injected in tests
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

/** AI_THINKING_LEVEL (minimal | low | medium), Gemini 3+ only. Default from config. */
function thinkingLevelFromEnv(env: Env): ThinkingLevelSetting | undefined {
  const value = env.AI_THINKING_LEVEL?.trim().toLowerCase();
  return value === "minimal" || value === "low" || value === "medium"
    ? value
    : AI_SETTINGS.thinkingLevel;
}


export function createGeminiProvider(options: GeminiProviderOptions = {}): AIProvider {
  const env = options.env ?? process.env;
  const settings = { ...AI_SETTINGS, thinkingLevel: thinkingLevelFromEnv(env), ...options.settings };
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  let client = options.client;
  // Lives as long as this server instance (the provider is cached), so it spans requests.
  const cooldowns = new Map<string, { until: number; reason: AIErrorCode }>();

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
    timeoutMs: number,
  ): Promise<{ log: AICallLog; text?: string; status?: number; transient?: boolean }> {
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
      }, timeoutMs);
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
      const { code, status, transient } = classifyError(err);
      // Server log only: status and code, never the prompt or the key.
      console.error(`[ai:gemini] ${req.kind} failed: ${code}${status ? ` (HTTP ${status})` : ""}`);
      return { log: log(code), status, transient };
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

    // Retry plan, all inside one deadline (52s by default; route limit is 60s):
    // 1. primary model; 2. on a brief server error, primary again after an exponential backoff;
    // 3. otherwise (timeout, repeat errors, 429, daily quota gone) switch to the fallback model,
    //    which has its own quota and capacity. Models that just failed hard are skipped for a while
    //    (see cooldowns), so a busy or exhausted model isn't hammered on every request.
    // bad_config, missing_key and safety_block never retry or fall back.
    const deadline = Math.min(req.deadline ?? Infinity, now() + settings.totalBudgetMs);
    const primary: string = model;
    const fallback = settings.fallbackAttempts > 0 ? fallbackModel() : null;
    const calls: AICallLog[] = [];
    const tries = new Map<string, number>();
    const started = now();
    const summary = (outcome: string) =>
      console.info(
        `[ai:gemini] ${req.kind} ${outcome} attempts=${calls.length} ms=${now() - started} path=${calls.map((c) => `${c.model}:${c.error ?? "ok"}`).join(",") || "none"}`,
      );

    const startWith = [primary, fallback].find((m): m is string => Boolean(m) && !coolingDown(m!));
    if (!startWith) {
      // Every model failed hard very recently: answer at once instead of spending quota.
      const error = cooldowns.get(primary)?.reason ?? "provider_error";
      summary(`skipped (all models cooling down: ${error})`);
      return { ok: false, error, calls };
    }
    let current: string = startWith;
    let lastError: AIErrorCode = "provider_error";
    let sameModelFailures = 0;

    for (;;) {
      const timeLeft = deadline - now();
      if (timeLeft < settings.minAttemptMs) break;
      tries.set(current, (tries.get(current) ?? 0) + 1);
      const result = await callOnce(current, req, Math.min(settings.requestTimeoutMs, timeLeft));
      calls.push(result.log);
      if (result.text !== undefined) {
        cooldowns.delete(current);
        summary(`ok model=${current}`);
        return { ok: true, text: result.text, calls, model: current };
      }
      lastError = result.log.error ?? "provider_error";
      sameModelFailures++;
      noteFailure(current, lastError, Boolean(result.transient), sameModelFailures);

      const next = nextStep(lastError, Boolean(result.transient), current);
      if (!next) break;
      if (deadline - now() - next.delay < settings.minAttemptMs) break;
      await sleep(next.delay);
      if (next.model !== current) sameModelFailures = 0;
      current = next.model;
    }
    summary(`failed error=${lastError}`);
    return { ok: false, error: lastError, calls };

    /** Which model to try next and how long to wait, or null to stop. */
    function nextStep(error: AIErrorCode, transient: boolean, used: string) {
      const n = tries.get(used) ?? 1;
      // Exponential backoff with jitter: ~1s, 2s, 4s...
      const backoff = settings.transientBackoffMs * 2 ** (n - 1) + Math.random() * settings.transientBackoffMs * 0.5;
      const canUse = (m: string, max: number) => (tries.get(m) ?? 0) < max && !coolingDown(m);
      const other = used === primary ? fallback : primary;
      const otherMax = other === fallback ? settings.fallbackAttempts : 1 + settings.primaryRetries;
      const toOther = (delay: number) => (other && canUse(other, otherMax) ? { model: other, delay } : null);

      if (error === "quota_exhausted") {
        // Daily quota is per model: the other model may still have some.
        return toOther(0);
      }
      if (error === "rate_limited") {
        // Short 429: wait, then switch (or retry the same model once if there is nothing else).
        return toOther(settings.rateLimitBackoffMs) ??
          (!other && canUse(used, 1 + settings.primaryRetries) ? { model: used, delay: settings.rateLimitBackoffMs } : null);
      }
      if (error === "timeout") {
        // A slow model rarely gets faster on the next try: switch.
        return toOther(settings.transientBackoffMs * 0.5);
      }
      if (transient) {
        const max = used === primary ? 1 + settings.primaryRetries : settings.fallbackAttempts;
        if (canUse(used, max)) return { model: used, delay: backoff };
        return toOther(backoff);
      }
      return null; // safety_block, bad_config, missing_key, etc.
    }
  }

  /** True while a model is being skipped after a hard failure. */
  function coolingDown(m: string) {
    const c = cooldowns.get(m);
    if (!c) return false;
    if (c.until > now()) return true;
    cooldowns.delete(m);
    return false;
  }

  /** Remember models that are out of quota, overloaded or very slow, so we skip them for a while. */
  function noteFailure(m: string, error: AIErrorCode, transient: boolean, consecutive: number) {
    let ms = 0;
    if (error === "quota_exhausted") ms = settings.quotaCooldownMs;
    else if (error === "timeout" || (transient && consecutive >= 2)) ms = settings.overloadCooldownMs;
    if (ms > 0) {
      cooldowns.set(m, { until: now() + ms, reason: error });
      console.warn(`[ai:gemini] skipping ${m} for ${Math.round(ms / 1000)}s after ${error}`);
    }
  }

  /** Fallback model: AI_FALLBACK_MODEL, else AI_FAST_MODEL. Null if neither is set. */
  function fallbackModel(): string | null {
    return env.AI_FALLBACK_MODEL?.trim() || env.AI_FAST_MODEL?.trim() || null;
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

function classifyError(err: unknown): { code: AIErrorCode; status?: number; transient?: boolean } {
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
  // 500/502/503 and "overloaded"/"UNAVAILABLE" are usually brief: worth retrying.
  const transient =
    (status !== undefined && [500, 502, 503].includes(status)) ||
    /UNAVAILABLE|overloaded|INTERNAL/i.test(message);
  return { code: "provider_error", status, transient };
}
