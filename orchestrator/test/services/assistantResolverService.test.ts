import { describe, expect, it } from "vitest";

import { AssistantResolverService, type AssistantCompanyContext } from "../../src/services/assistantResolverService.js";

const resolver = new AssistantResolverService();

const baseContext: AssistantCompanyContext = {
  employees: [
    { id: "11111111-1111-1111-1111-111111111111", name: "John Smith" },
    { id: "22222222-2222-2222-2222-222222222222", name: "Jane White" },
  ],
  statuses: [
    { id: "33333333-3333-3333-3333-333333333333", name: "Vacation", deleted_at: null },
    { id: "44444444-4444-4444-4444-444444444444", name: "Sick", deleted_at: null },
  ],
  tagTypes: [{ id: "55555555-5555-5555-5555-555555555555", name: "Residency" }],
  tags: [{ id: "66666666-6666-6666-6666-666666666666", tag_type_id: "55555555-5555-5555-5555-555555555555", name: "USA" }],
  employeeTags: [
    { employee_id: "11111111-1111-1111-1111-111111111111", tag_id: "66666666-6666-6666-6666-666666666666" },
  ],
};

describe("AssistantResolverService", () => {
  it("rejects unknown statuses with suggestions", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_set_status",
            selector: {
              employeeNames: ["John Smith"],
            },
            statusName: "UnexpectedStatus",
            dateRef: {
              kind: "single",
              date: "2026-02-10",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-10T00:00:00.000Z"),
    );

    expect(result.kind).toBe("reject");
    expect(result.message).toMatch(/Unknown status/i);
  });

  it("asks clarification for ambiguous employee names", () => {
    const ambiguousContext: AssistantCompanyContext = {
      ...baseContext,
      employees: [
        { id: "11111111-1111-1111-1111-111111111111", name: "Alex Kim" },
        { id: "22222222-2222-2222-2222-222222222222", name: "Alex Kim" },
      ],
    };

    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_clear_status",
            selector: {
              employeeNames: ["Alex Kim"],
            },
            dateRef: {
              kind: "single",
              date: "2026-02-10",
            },
            confidence: 1,
          },
        ],
      },
      ambiguousContext,
      "UTC",
      new Date("2026-02-10T00:00:00.000Z"),
    );

    expect(result.kind).toBe("clarify");
    expect(result.message).toMatch(/Ambiguous employee name/i);
  });

  it("asks clarification on low-confidence tag match", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_clear_status",
            selector: {
              tagTypeName: "Residency",
              tagName: "zzzzzz",
            },
            dateRef: {
              kind: "single",
              date: "2026-02-10",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-10T00:00:00.000Z"),
    );

    expect(result.kind).toBe("clarify");
    expect(result.message).toMatch(/tag/i);
  });

  it("resolves this_week to weekdays and requires confirmation for clear", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_clear_status",
            selector: {
              employeeNames: ["John Smith"],
            },
            dateRef: {
              kind: "this_week",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-11T10:00:00.000Z"),
    );

    expect(result.kind).toBe("execute");
    if (result.kind !== "execute") {
      return;
    }

    expect(result.requiresConfirmation).toBe(true);
    expect(result.operations).toHaveLength(1);
    expect(result.operations[0]?.type).toBe("days_off_clear_status");
    if (result.operations[0]?.type !== "days_off_clear_status") {
      return;
    }

    expect(result.operations[0].dates).toEqual([
      "2026-02-09",
      "2026-02-10",
      "2026-02-11",
      "2026-02-12",
      "2026-02-13",
    ]);
  });

  it("parses today keyword for single date", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_set_status",
            selector: {
              employeeNames: ["John Smith"],
            },
            statusName: "Vacation",
            dateRef: {
              kind: "single",
              date: "today",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-10T08:00:00.000Z"),
      "set vacation for John Smith today",
    );

    expect(result.kind).toBe("execute");
    if (result.kind !== "execute") {
      return;
    }

    expect(result.operations[0]?.type).toBe("days_off_set_status");
    if (result.operations[0]?.type !== "days_off_set_status") {
      return;
    }

    expect(result.operations[0].dates).toEqual(["2026-02-10"]);
  });

  it("normalizes model year when user did not provide year", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_set_status",
            selector: {
              employeeNames: ["John Smith"],
            },
            statusName: "Vacation",
            dateRef: {
              kind: "single",
              date: "2023-02-23",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-10T08:00:00.000Z"),
      "поставь отпуск John Smith на 23 февраля",
    );

    expect(result.kind).toBe("execute");
    if (result.kind !== "execute") {
      return;
    }

    expect(result.operations[0]?.type).toBe("days_off_set_status");
    if (result.operations[0]?.type !== "days_off_set_status") {
      return;
    }

    expect(result.operations[0].dates).toEqual(["2026-02-23"]);
  });

  it("accepts month-day shorthand in model date", () => {
    const result = resolver.resolvePlan(
      {
        intent: "execute",
        operations: [
          {
            type: "days_off_set_status",
            selector: {
              employeeNames: ["John Smith"],
            },
            statusName: "Vacation",
            dateRef: {
              kind: "single",
              date: "02-23",
            },
            confidence: 1,
          },
        ],
      },
      baseContext,
      "UTC",
      new Date("2026-02-10T08:00:00.000Z"),
      "поставь 23 февраля vacation John Smith",
    );

    expect(result.kind).toBe("execute");
    if (result.kind !== "execute") {
      return;
    }

    expect(result.operations[0]?.type).toBe("days_off_set_status");
    if (result.operations[0]?.type !== "days_off_set_status") {
      return;
    }

    expect(result.operations[0].dates).toEqual(["2026-02-23"]);
  });
});
