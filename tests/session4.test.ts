import { describe, expect, it, vi } from "vitest";
import { createGeminiProvider } from "@/lib/ai/providers/gemini";
import { canDeleteAttempt, collectDescendants } from "@/lib/attempt-tree";
import { pickAnotherChallenge } from "@/lib/challenge-picker";
import { generateFeedback } from "@/lib/feedback";
import { decideLimit } from "@/lib/server/ai-usage";
import { GEMINI_ENV, INPUT, STRUCTURED_REQUEST, fakeGeminiClient, httpError, validOutput } from "./helpers";

const ok = { text: JSON.stringify(validOutput()), candidates: [{ finishReason: "STOP" }] };
const WITH_FALLBACK = { ...GEMINI_ENV, AI_FALLBACK_MODEL: "fallback-model" };

/** Records which model each call used. */
function modelRecordingClient(steps: Parameters<typeof fakeGeminiClient>[0]) {
  const fake = fakeGeminiClient(steps);
  const models: string[] = [];
  const original = fake.client.models.generateContent;
  fake.client.models.generateContent = (params) => {
    models.push(params.model);
    return original(params);
  };
  return { ...fake, models };
}

function quietErrors() {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

const noSleep = async () => {};

describe("retry plan with fallback model", () => {
  it("retries the primary once after a 503, then succeeds on it", async () => {
    const { client, models } = modelRecordingClient([httpError(503, "UNAVAILABLE"), ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: true, model: "test-model" });
    expect(models).toEqual(["test-model", "test-model"]);
  });

  it("switches to the fallback after two primary 503s, and reports the fallback as the model used", async () => {
    const { client, models } = modelRecordingClient([httpError(503), httpError(503), ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: true, model: "fallback-model" });
    expect(models).toEqual(["test-model", "test-model", "fallback-model"]);
    expect(result.calls.map((c) => c.model)).toEqual(["test-model", "test-model", "fallback-model"]);
  });

  it("uses at most 2 fallback attempts, then gives up", async () => {
    const { client, callCount } = fakeGeminiClient(Array.from({ length: 10 }, () => httpError(503)));
    const log = quietErrors();
    const result = await createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: false, error: "provider_error" });
    expect(callCount()).toBe(4); // primary x2 + fallback x2
  });

  it("goes straight to the fallback after a timeout", async () => {
    const { client, models } = modelRecordingClient(["hang", ok]);
    const result = await createGeminiProvider({
      env: WITH_FALLBACK,
      client,
      sleep: noSleep,
      settings: { requestTimeoutMs: 20, minAttemptMs: 0 },
    }).generateStructured(STRUCTURED_REQUEST);
    expect(result).toMatchObject({ ok: true, model: "fallback-model" });
    expect(models).toEqual(["test-model", "fallback-model"]);
  });

  it("goes straight to the fallback after a short 429, waiting first", async () => {
    const waits: number[] = [];
    const { client, models } = modelRecordingClient([httpError(429, "Too many requests"), ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({
      env: WITH_FALLBACK,
      client,
      sleep: async (ms) => {
        waits.push(ms);
      },
    }).generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: true, model: "fallback-model" });
    expect(models).toEqual(["test-model", "fallback-model"]);
    expect(waits).toEqual([2000]);
  });

  it.each([
    ["bad_config", httpError(404, "model not found")],
    ["missing_key", httpError(403, "API key not valid")],
  ])("never retries or falls back on %s", async (code, error) => {
    const { client, callCount } = fakeGeminiClient([error, ok, ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: false, error: code });
    expect(callCount()).toBe(1);
  });

  it("falls back at once when the primary's daily quota is gone (quotas are per model)", async () => {
    const { client, models } = modelRecordingClient([httpError(429, "Quota exceeded, limit: 0"), ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: true, model: "fallback-model" });
    expect(models).toEqual(["test-model", "fallback-model"]);
  });

  it("waits longer before each retry (exponential backoff)", async () => {
    const waits: number[] = [];
    const { client } = fakeGeminiClient(Array.from({ length: 10 }, () => httpError(503)));
    const log = quietErrors();
    vi.spyOn(Math, "random").mockReturnValue(0);
    await createGeminiProvider({
      env: WITH_FALLBACK,
      client,
      sleep: async (ms) => void waits.push(ms),
    }).generateStructured(STRUCTURED_REQUEST);
    vi.mocked(Math.random).mockRestore();
    log.mockRestore();
    // primary 503 -> wait 1s -> primary 503 -> wait 2s -> fallback 503 -> wait 1s -> fallback 503
    expect(waits).toEqual([1000, 2000, 1000]);
  });

  it("skips an overloaded model on the next request, then tries it again after the cooldown", async () => {
    let clock = 1_000_000;
    const { client, models } = modelRecordingClient([httpError(503), httpError(503), ok, ok, ok]);
    const log = quietErrors();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const provider = createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep, now: () => clock });
    await provider.generateStructured(STRUCTURED_REQUEST); // primary x2 fail, fallback ok
    await provider.generateStructured(STRUCTURED_REQUEST); // primary skipped
    clock += 61_000;
    await provider.generateStructured(STRUCTURED_REQUEST); // cooldown over: primary again
    [log, info, warn].forEach((s) => s.mockRestore());
    expect(models).toEqual(["test-model", "test-model", "fallback-model", "fallback-model", "test-model"]);
  });

  it("answers at once, without calling the API, when every model is out of quota", async () => {
    const { client, callCount } = fakeGeminiClient([
      httpError(429, "Quota exceeded, limit: 0"),
      httpError(429, "Quota exceeded, limit: 0"),
      ok,
    ]);
    const spies = [quietErrors(), vi.spyOn(console, "info").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
    const provider = createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep });
    const first = await provider.generateStructured(STRUCTURED_REQUEST);
    const second = await provider.generateStructured(STRUCTURED_REQUEST);
    spies.forEach((s) => s.mockRestore());
    expect(first).toMatchObject({ ok: false, error: "quota_exhausted" });
    expect(second).toMatchObject({ ok: false, error: "quota_exhausted", calls: [] });
    expect(callCount()).toBe(2);
  });

  it("stays inside the total time budget even when every call is slow", async () => {
    const { client } = fakeGeminiClient(Array.from({ length: 10 }, () => "hang" as const));
    const started = Date.now();
    const result = await createGeminiProvider({
      env: WITH_FALLBACK,
      client,
      settings: { requestTimeoutMs: 100, totalBudgetMs: 250, minAttemptMs: 30, transientBackoffMs: 10 },
    }).generateStructured(STRUCTURED_REQUEST);
    expect(result.ok).toBe(false);
    expect(Date.now() - started).toBeLessThan(400);
  });

  it("generateFeedback records the model that actually answered", async () => {
    const { client } = fakeGeminiClient([httpError(503), httpError(503), ok]);
    const provider = createGeminiProvider({ env: WITH_FALLBACK, client, sleep: noSleep });
    const log = quietErrors();
    const result = await generateFeedback(INPUT, { provider });
    log.mockRestore();
    expect(result.ok && result.model).toBe("fallback-model");
  });

  it("reads AI_THINKING_LEVEL and ignores invalid values", async () => {
    const seen: unknown[] = [];
    const make = (level: string) => {
      const { client } = fakeGeminiClient([ok]);
      const original = client.models.generateContent;
      client.models.generateContent = (params) => {
        seen.push(params.config?.thinkingConfig);
        return original(params);
      };
      const env = { ...GEMINI_ENV, AI_FEEDBACK_MODEL: "gemini-3.6-flash", AI_THINKING_LEVEL: level };
      return createGeminiProvider({ env, client });
    };
    await make("minimal").generateStructured(STRUCTURED_REQUEST);
    await make("bogus").generateStructured(STRUCTURED_REQUEST);
    expect(seen).toEqual([{ thinkingLevel: "MINIMAL" }, { thinkingLevel: "LOW" }]);
  });
});

describe("daily limit decision", () => {
  const limits = { userLimit: 10, ipLimit: 30, globalCap: 150 };

  it("allows when under every limit", () => {
    expect(decideLimit({ userSuccesses: 9, ipSuccesses: 29, globalUsed: 149 }, limits)).toBe("ok");
  });
  it("returns daily_limit at the per-user limit", () => {
    expect(decideLimit({ userSuccesses: 10, ipSuccesses: 0, globalUsed: 0 }, limits)).toBe("daily_limit");
  });
  it("returns daily_limit at the per-IP limit", () => {
    expect(decideLimit({ userSuccesses: 0, ipSuccesses: 30, globalUsed: 0 }, limits)).toBe("daily_limit");
  });
  it("returns high_demand at the global cap, before the personal limits", () => {
    expect(decideLimit({ userSuccesses: 10, ipSuccesses: 30, globalUsed: 150 }, limits)).toBe("high_demand");
  });
});

describe("deleting answers", () => {
  const rows = [
    { id: "a", user_id: "u1", parent_attempt_id: null },
    { id: "b", user_id: "u1", parent_attempt_id: "a" },
    { id: "c", user_id: "u1", parent_attempt_id: "b" },
    { id: "d", user_id: "u1", parent_attempt_id: "a" },
    { id: "x", user_id: "u1", parent_attempt_id: null },
  ];

  it("only lets the owner delete", () => {
    expect(canDeleteAttempt(rows[0], "u1")).toBe(true);
    expect(canDeleteAttempt(rows[0], "someone-else")).toBe(false);
    expect(canDeleteAttempt(undefined, "u1")).toBe(false);
  });

  it("collects every descending revision, children before parents", () => {
    const order = collectDescendants("a", rows);
    expect(new Set(order)).toEqual(new Set(["a", "b", "c", "d"]));
    expect(order.indexOf("c")).toBeLessThan(order.indexOf("b"));
    expect(order.indexOf("b")).toBeLessThan(order.indexOf("a"));
    expect(order.at(-1)).toBe("a");
    expect(collectDescendants("x", rows)).toEqual(["x"]);
  });
});

describe("try another challenge", () => {
  const slugs = ["a", "b", "c", "d"];

  it("prefers challenges the person hasn't tried and never the current one", () => {
    for (let i = 0; i < 20; i++) {
      const pick = pickAnotherChallenge(slugs, ["b", "c"], "a");
      expect(pick).toBe("d");
    }
  });

  it("falls back to any other challenge when all have been tried", () => {
    const pick = pickAnotherChallenge(slugs, slugs, "a", () => 0.99);
    expect(pick).not.toBe("a");
    expect(slugs).toContain(pick);
  });

  it("returns null when there is no other challenge", () => {
    expect(pickAnotherChallenge(["a"], [], "a")).toBeNull();
  });
});
