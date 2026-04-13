import { describe, expect, it } from "vitest";

import { detectLanguage, fuzzyScore, parseConfirmDecision } from "../../src/services/assistantText.js";

describe("assistantText", () => {
  it("detects russian text", () => {
    expect(detectLanguage("\u043f\u0440\u0438\u0432\u0435\u0442")).toBe("ru");
    expect(detectLanguage("hello")).toBe("en");
  });

  it("parses yes/no decisions in english and russian", () => {
    expect(parseConfirmDecision("yes please")).toBe("yes");
    expect(parseConfirmDecision("@assistant no")).toBe("no");
    expect(parseConfirmDecision("<@U012345> yes")).toBe("yes");
    expect(parseConfirmDecision("<@U012345> no!")).toBe("no");
    expect(parseConfirmDecision("\u0434\u0430")).toBe("yes");
    expect(parseConfirmDecision("\u043d\u0435\u0442")).toBe("no");
    expect(parseConfirmDecision("maybe")).toBe("unknown");
  });

  it("supports fuzzy transliteration scoring", () => {
    const score = fuzzyScore("Dzhon", "\u0414\u0436\u043e\u043d");
    expect(score).toBeGreaterThan(0.6);
  });
});
