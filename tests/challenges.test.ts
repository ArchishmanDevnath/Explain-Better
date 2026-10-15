import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { challengeTypeInfo, CHALLENGE_TYPE_KEYS } from "@/lib/challenge-types";
import { validateChallenges } from "@/lib/challenge-validation";

const text = readFileSync(join(process.cwd(), "docs/challenges.json"), "utf8");

describe("docs/challenges.json", () => {
  it("passes every validation rule", () => {
    expect(validateChallenges(text).errors).toEqual([]);
  });

  it("has 3 to 5 challenges for each new type and 36 to 44 new ones in total", () => {
    const { byType, total } = validateChallenges(text);
    const newTypes = CHALLENGE_TYPE_KEYS.slice(6);
    expect(newTypes).toHaveLength(9);
    for (const t of newTypes) {
      expect(byType[t]).toBeGreaterThanOrEqual(3);
      expect(byType[t]).toBeLessThanOrEqual(5);
    }
    expect(total - 40).toBeGreaterThanOrEqual(36);
    expect(total - 40).toBeLessThanOrEqual(44);
  });

  it("detects a change to the original 40", () => {
    const data = JSON.parse(text);
    data[0].title = data[0].title + "!";
    expect(validateChallenges(JSON.stringify(data)).errors.join(" ")).toMatch(/first 40/);
  });

  it("catches bad fields, duplicates and unknown types", () => {
    const bad = [
      { title: "A", prompt: "too short", type: "nope", topic: "x", difficulty: 4, audience: "" },
      { title: "A", prompt: "one two three four five six seven eight", type: "pitch", topic: "x", difficulty: 1, audience: "y" },
    ];
    const errors = validateChallenges(JSON.stringify(bad)).errors.join("\n");
    expect(errors).toMatch(/unknown type/);
    expect(errors).toMatch(/difficulty/);
    expect(errors).toMatch(/duplicate title/);
    expect(errors).toMatch(/prompt has 2 words/);
  });

  it("rejects invalid JSON", () => {
    expect(validateChallenges("[{").errors[0]).toMatch(/not valid JSON/);
  });
});

describe("challengeTypeInfo", () => {
  it("knows the new types and falls back for unknown ones", () => {
    expect(challengeTypeInfo("spot-the-flaw").label).toBe("Spot the flaw");
    const unknown = challengeTypeInfo("mystery_type");
    expect(unknown.label).toBe("Mystery type");
    expect(unknown.icon).toBeTruthy();
  });
});
