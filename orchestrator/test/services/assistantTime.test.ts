import { describe, expect, it } from "vitest";

import {
  dateRangeWeekdays,
  getMonthBucket,
  resolveDateWithoutYear,
  weekdaysForThisWeek,
} from "../../src/services/assistantTime.js";

describe("assistantTime", () => {
  it("builds month bucket in company timezone", () => {
    const bucket = getMonthBucket(new Date("2026-02-10T12:00:00.000Z"), "UTC");
    expect(bucket).toBe("2026-02-01");
  });

  it("returns weekdays for this week", () => {
    const dates = weekdaysForThisWeek(new Date("2026-02-11T10:00:00.000Z"), "UTC");
    expect(dates).toEqual([
      "2026-02-09",
      "2026-02-10",
      "2026-02-11",
      "2026-02-12",
      "2026-02-13",
    ]);
  });

  it("applies no-year rule: past month goes to next year", () => {
    const now = new Date("2026-03-20T12:00:00.000Z");
    expect(resolveDateWithoutYear("10.02", now, "UTC")).toBe("2027-02-10");
    expect(resolveDateWithoutYear("10.04", now, "UTC")).toBe("2026-04-10");
  });

  it("parses relative date keywords", () => {
    const now = new Date("2026-02-10T12:00:00.000Z");
    expect(resolveDateWithoutYear("today", now, "UTC")).toBe("2026-02-10");
    expect(resolveDateWithoutYear("сегодня", now, "UTC")).toBe("2026-02-10");
    expect(resolveDateWithoutYear("tomorrow", now, "UTC")).toBe("2026-02-11");
  });

  it("supports month-day shorthand from model output", () => {
    const now = new Date("2026-02-10T12:00:00.000Z");
    expect(resolveDateWithoutYear("02-23", now, "UTC")).toBe("2026-02-23");
    expect(resolveDateWithoutYear("2/23", now, "UTC")).toBe("2026-02-23");
  });

  it("keeps only weekdays for explicit ranges", () => {
    const dates = dateRangeWeekdays("2026-02-06", "2026-02-10");
    expect(dates).toEqual(["2026-02-06", "2026-02-09", "2026-02-10"]);
  });
});
