import { describe, expect, it } from "vitest";

import { computeNextRunAt } from "../../src/services/scheduleTime.js";

describe("computeNextRunAt", () => {
  it("returns next run for UTC cron expression", () => {
    const nextRunAt = computeNextRunAt("0 9 * * *", "UTC", new Date("2025-01-01T08:30:00.000Z"));
    expect(nextRunAt).toBe("2025-01-01T09:00:00.000Z");
  });

  it("moves to next day when current date is already at cron boundary", () => {
    const nextRunAt = computeNextRunAt("0 9 * * *", "UTC", new Date("2025-01-01T09:00:00.000Z"));
    expect(nextRunAt).toBe("2025-01-02T09:00:00.000Z");
  });

  it("respects timezone when computing next run", () => {
    const nextRunAt = computeNextRunAt(
      "0 9 * * *",
      "America/New_York",
      new Date("2025-01-01T12:30:00.000Z"),
    );
    expect(nextRunAt).toBe("2025-01-01T14:00:00.000Z");
  });
});

