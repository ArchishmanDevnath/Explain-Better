import { describe, expect, it, vi } from "vitest";
import { createGeminiProvider } from "@/lib/ai/providers/gemini";
import { buildSystemPrompt, buildUserMessage } from "@/lib/feedback";
import { SPOKEN_NOTE } from "@/lib/feedback/prompt";
import { RESEARCH_SOURCES } from "@/lib/research-sources";
import { appendDictation, paceMessage, wordsPerMinute } from "@/lib/speech";
import { failureStreak, goldenKey, pendingItems } from "@/scripts/golden-progress";
import { GEMINI_ENV, INPUT, STRUCTURED_REQUEST, fakeGeminiClient, httpError, validOutput } from "./helpers";

const ok = { text: JSON.stringify(validOutput()), candidates: [{ finishReason: "STOP" }] };

function quietErrors() {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

describe("Gemini 503 retries", () => {
  it("retries 503 / UNAVAILABLE with growing, jittered waits, then succeeds", async () => {
    const waits: number[] = [];
    const { client, callCount } = fakeGeminiClient([
      httpError(503, "The model is overloaded. Please try again later."),
      httpError(503, "UNAVAILABLE"),
      ok,
    ]);
    const log = quietErrors();
    const result = await createGeminiProvider({
      env: GEMINI_ENV,
      client,
      sleep: async (ms) => {
        waits.push(ms);
      },
      settings: { minAttemptMs: 0 },
    }).generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result.ok).toBe(true);
    expect(callCount()).toBe(3);
    expect(waits).toHaveLength(2);
    expect(waits[0]).toBeGreaterThanOrEqual(1000);
    expect(waits[0]).toBeLessThan(1500);
    expect(waits[1]).toBeGreaterThanOrEqual(2000);
    expect(waits[1]).toBeLessThan(2500);
  });

  it("stops after the maximum number of server retries", async () => {
    const { client, callCount } = fakeGeminiClient(Array.from({ length: 10 }, () => httpError(500)));
    const log = quietErrors();
    const result = await createGeminiProvider({
      env: GEMINI_ENV,
      client,
      sleep: async () => {},
      settings: { minAttemptMs: 0 },
    }).generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: false, error: "provider_error" });
    expect(callCount()).toBe(4); // 1 try + 3 retries
  });

  it("never runs past the total time budget", async () => {
    const { client } = fakeGeminiClient(Array.from({ length: 50 }, () => httpError(503)));
    const log = quietErrors();
    const started = Date.now();
    await createGeminiProvider({
      env: GEMINI_ENV,
      client,
      settings: { serverRetryMax: 50, serverBackoffMs: 40, totalBudgetMs: 250, minAttemptMs: 20 },
    }).generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(Date.now() - started).toBeLessThan(400);
  });

  it("does not retry quota_exhausted", async () => {
    const { client, callCount } = fakeGeminiClient([httpError(429, "limit: 0"), ok]);
    const log = quietErrors();
    const result = await createGeminiProvider({ env: GEMINI_ENV, client, sleep: async () => {} })
      .generateStructured(STRUCTURED_REQUEST);
    log.mockRestore();
    expect(result).toMatchObject({ ok: false, error: "quota_exhausted" });
    expect(callCount()).toBe(1);
  });
});

describe("voice answers", () => {
  it("adds the dictation note to the user message only when spoken", () => {
    expect(buildUserMessage({ ...INPUT, spoken: true })).toContain(SPOKEN_NOTE);
    expect(buildUserMessage(INPUT)).not.toContain(SPOKEN_NOTE);
    expect(buildSystemPrompt()).not.toContain(SPOKEN_NOTE);
  });

  it("computes words per minute and a calm pace line", () => {
    expect(wordsPerMinute(150, 60)).toBe(150);
    expect(wordsPerMinute(100, 40)).toBe(150);
    expect(wordsPerMinute(10, 3)).toBeNull();
    expect(wordsPerMinute(0, 60)).toBeNull();
    expect(paceMessage(140)).toMatch(/comfortable/);
    expect(paceMessage(null)).toMatch(/Not enough/);
  });

  it("appends dictated text with a single space", () => {
    expect(appendDictation("", " hello ")).toBe("hello");
    expect(appendDictation("First part.", "second part")).toBe("First part. second part");
    expect(appendDictation("Ends with space ", "next")).toBe("Ends with space next");
    expect(appendDictation("Same", "  ")).toBe("Same");
  });
});

describe("golden resume", () => {
  const items = [
    { id: 1, answers: [{ label: "A" }, { label: "B" }] },
    { id: 3, answers: [{ label: "A" }] },
  ];

  it("skips finished items", () => {
    const partial = { [goldenKey(1, "A")]: {} as never };
    expect(pendingItems(items, partial).map((p) => goldenKey(p.item.id, p.answer.label))).toEqual(["1B", "3A"]);
    expect(pendingItems(items, {})).toHaveLength(3);
  });

  it("counts consecutive failures and resets on success", () => {
    const streak = failureStreak();
    expect(streak.record(false)).toBe(1);
    expect(streak.record(false)).toBe(2);
    expect(streak.record(true)).toBe(0);
    expect(streak.record(false)).toBe(1);
  });
});

describe("/why research sources", () => {
  it("every source has a title, authors, year, journal and an https link", () => {
    expect(RESEARCH_SOURCES.length).toBeGreaterThanOrEqual(5);
    expect(RESEARCH_SOURCES.length).toBeLessThanOrEqual(7);
    for (const s of RESEARCH_SOURCES) {
      expect(s.title.trim()).not.toBe("");
      expect(s.authors.trim()).not.toBe("");
      expect(s.journal.trim()).not.toBe("");
      expect(s.finding.trim()).not.toBe("");
      expect(Number.isInteger(s.year) && s.year > 1900 && s.year <= new Date().getFullYear()).toBe(true);
      expect(s.url).toMatch(/^https:\/\/\S+$/);
    }
    expect(new Set(RESEARCH_SOURCES.map((s) => s.id)).size).toBe(RESEARCH_SOURCES.length);
  });
});
