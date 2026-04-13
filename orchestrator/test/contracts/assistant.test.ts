import { describe, expect, it } from "vitest";

import { assistantPlanSchema } from "../../src/contracts/assistant.js";

describe("assistant plan schema", () => {
  it("accepts nullable optional fields from model output", () => {
    const plan = assistantPlanSchema.parse({
      intent: "execute",
      responseLanguage: null,
      clarificationQuestion: null,
      rejectionReason: null,
      operations: [
        {
          type: "employee_set_first_day",
          selector: {
            employeeNames: ["John Smith", null, "   "],
          },
          markerDate: null,
          confidence: "0.75",
        },
      ],
    });

    expect(plan.responseLanguage).toBeUndefined();
    expect(plan.clarificationQuestion).toBeUndefined();
    expect(plan.rejectionReason).toBeUndefined();
    expect(plan.operations[0]?.markerDate).toBeUndefined();
    expect(plan.operations[0]?.selector?.employeeNames).toEqual(["John Smith"]);
    expect(plan.operations[0]?.confidence).toBeCloseTo(0.75);
  });

  it("accepts long clarification text", () => {
    const clarification = "a".repeat(1200);
    const plan = assistantPlanSchema.parse({
      intent: "clarify",
      clarificationQuestion: clarification,
    });

    expect(plan.intent).toBe("clarify");
    expect(plan.clarificationQuestion).toBe(clarification);
  });
});
