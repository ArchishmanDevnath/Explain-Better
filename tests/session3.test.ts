import { describe, expect, it } from "vitest";
import { buildSystemPrompt, buildUserMessage } from "@/lib/feedback";
import { SPOKEN_NOTE } from "@/lib/feedback/prompt";
import { RESEARCH_SOURCES } from "@/lib/research-sources";
import { appendDictation, paceMessage, wordsPerMinute } from "@/lib/speech";
import { failureStreak, goldenKey, pendingItems } from "@/scripts/golden-progress";
import { INPUT } from "./helpers";

// Retry and fallback tests live in session4.test.ts.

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
    expect(RESEARCH_SOURCES.length).toBeLessThanOrEqual(8);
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
