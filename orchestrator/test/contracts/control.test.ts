import { describe, expect, it } from "vitest";

import {
  createApiClientSchema,
  debugNotifyNowSchema,
  scheduleNotificationsSchema,
  updateProfileSchema,
  upsertScheduleSchema,
  webchatConversationQuerySchema,
} from "../../src/contracts/control.js";

describe("control contracts", () => {
  it("applies defaults for upsert schedule payload", () => {
    const payload = upsertScheduleSchema.parse({
      companyId: "11111111-1111-1111-1111-111111111111",
      channelBindingId: "22222222-2222-2222-2222-222222222222",
      name: "Daily",
      cronExpr: "0 9 * * *",
      template: "daily_summary",
    });

    expect(payload.timezone).toBe("UTC");
    expect(payload.isActive).toBe(true);
  });

  it("applies defaults for notification toggles", () => {
    const payload = scheduleNotificationsSchema.parse({});
    expect(payload).toEqual({
      daysOff: true,
      birthdays: true,
      anniversary: true,
    });
  });

  it("validates api client scopes", () => {
    expect(() =>
      createApiClientSchema.parse({
        companyId: "11111111-1111-1111-1111-111111111111",
        name: "Client",
        scopes: [],
      }),
    ).toThrow();
  });

  it("accepts optional debug notification fields", () => {
    const payload = debugNotifyNowSchema.parse({
      companyId: "11111111-1111-1111-1111-111111111111",
    });
    expect(payload).toEqual({
      companyId: "11111111-1111-1111-1111-111111111111",
    });
  });

  it("coerces webchat list limit", () => {
    const payload = webchatConversationQuerySchema.parse({
      companyId: "11111111-1111-1111-1111-111111111111",
      limit: "25",
    });
    expect(payload.limit).toBe(25);
  });

  it("accepts assistant execution settings in profile updates", () => {
    const payload = updateProfileSchema.parse({
      companyId: "11111111-1111-1111-1111-111111111111",
      settings: {
        assistantTimezone: "Europe/Berlin",
        assistantExecutionMode: "shadow",
        aiTokenLimit: 150000,
      },
    });

    expect(payload.settings?.assistantTimezone).toBe("Europe/Berlin");
    expect(payload.settings?.assistantExecutionMode).toBe("shadow");
    expect(payload.settings?.aiTokenLimit).toBe(150000);
  });
});
