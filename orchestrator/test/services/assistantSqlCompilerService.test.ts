import { describe, expect, it } from "vitest";

import { AssistantSqlCompilerService } from "../../src/services/assistantSqlCompilerService.js";

describe("AssistantSqlCompilerService", () => {
  it("compiles canonical SQL for supported operations", () => {
    const compiler = new AssistantSqlCompilerService();
    const sql = compiler.compile(
      [
        {
          type: "days_off_set_status",
          employeeIds: ["11111111-1111-1111-1111-111111111111"],
          dates: ["2026-02-10"],
          statusId: "22222222-2222-2222-2222-222222222222",
          confidence: 1,
        },
        {
          type: "employee_clear_first_day",
          employeeIds: ["33333333-3333-3333-3333-333333333333"],
          confidence: 1,
        },
      ],
      "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );

    expect(sql).toHaveLength(2);
    expect(sql[0]).toMatch(/INSERT INTO days_off/i);
    expect(sql[1]).toMatch(/UPDATE employees SET first_day = NULL/i);
  });
});
