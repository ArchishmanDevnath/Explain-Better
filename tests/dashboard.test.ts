import { describe, expect, it } from "vitest";
import { friendlyAuthError, validEmail } from "@/lib/auth-messages";
import { activityGrid, buildChains, greeting, skillExtremes, type DashItem } from "@/lib/dashboard";
import type { MetricName } from "@/lib/generated/rubric";

const scores = (n: number) =>
  ({
    Comprehensibility: n,
    "Logical Coherence": n,
    Relevance: n,
    "Audience Appropriateness": n,
    Sufficiency: n,
    Accuracy: n,
  }) as Record<MetricName, number>;

const item = (id: string, at: string, parentId: string | null, overall: number | null): DashItem => ({
  id,
  createdAt: at,
  parentId,
  title: `T-${id}`,
  slug: "s",
  feedback: overall === null ? null : { band: "Mostly clear", overall, scores: scores(overall) },
});

describe("dashboard chains", () => {
  it("groups revisions under their original and works out status and gain", () => {
    const chains = buildChains([
      item("a", "2026-10-01T10:00:00Z", null, 2.5),
      item("b", "2026-10-02T10:00:00Z", "a", 3.4),
      item("c", "2026-10-03T10:00:00Z", null, 3),
      item("d", "2026-10-04T10:00:00Z", null, null),
    ]);
    expect(chains.map((c) => [c.rootId, c.status, c.gain])).toEqual([
      ["d", "needs_feedback", null],
      ["c", "ready_to_revise", null],
      ["a", "revised", 0.9],
    ]);
    expect(chains[2].versions.map((v) => v.id)).toEqual(["a", "b"]);
  });

  it("treats an unscored revision as still needing feedback", () => {
    const [chain] = buildChains([item("a", "2026-10-01T10:00:00Z", null, 2), item("b", "2026-10-02T10:00:00Z", "a", null)]);
    expect(chain.status).toBe("needs_feedback");
  });
});

describe("activity and insights", () => {
  it("builds a fixed-length grid ending today", () => {
    const now = new Date("2026-10-31T06:00:00Z");
    const grid = activityGrid(["2026-10-31T05:00:00Z", "2026-10-31T05:30:00Z", "2026-10-30T05:00:00Z"], 2, now);
    expect(grid).toHaveLength(14);
    expect(grid.at(-1)).toEqual({ date: "2026-10-31", count: 2 });
    expect(grid.at(-2)).toEqual({ date: "2026-10-30", count: 1 });
  });

  it("finds strongest and weakest skills, or nothing when flat or empty", () => {
    const avg = { ...scores(3), Accuracy: 4.5, Sufficiency: 2 } as Record<MetricName, number | null>;
    expect(skillExtremes(avg)).toEqual({
      strongest: { metric: "Accuracy", score: 4.5 },
      weakest: { metric: "Sufficiency", score: 2 },
    });
    expect(skillExtremes(scores(3))).toBeNull();
  });

  it("greets by time of day in India time", () => {
    expect(greeting(new Date("2026-10-31T03:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-10-31T14:00:00Z"))).toBe("Good evening");
  });
});

describe("auth messages", () => {
  it("never shows raw errors and explains the email limit", () => {
    expect(friendlyAuthError({ status: 429, code: "over_email_send_rate_limit" }, "create")).toMatch(/email limit/);
    expect(friendlyAuthError({ code: "invalid_credentials" }, "login")).toMatch(/don't match/);
    expect(friendlyAuthError({ message: "secret internal detail" }, "login")).not.toMatch(/secret/);
    expect(validEmail("a@b.co")).toBe(true);
    expect(validEmail("nope")).toBe(false);
  });
});
