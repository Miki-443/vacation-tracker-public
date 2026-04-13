import { beforeEach, describe, expect, it, vi } from "vitest";

const computeNextRunAtMock = vi.fn(() => "2030-01-01T00:00:00.000Z");
const scheduleMissIncMock = vi.fn();
const scheduleLatencyObserveMock = vi.fn();

vi.mock("../../src/config/env.js", () => ({
  env: {
    ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH: 50,
    ORCHESTRATOR_JOB_MAX_RETRIES: 5,
  },
}));

vi.mock("../../src/services/scheduleTime.js", () => ({
  computeNextRunAt: computeNextRunAtMock,
}));

vi.mock("../../src/telemetry/metrics.js", () => ({
  scheduleMissTotal: {
    inc: scheduleMissIncMock,
  },
  scheduleMaterializationLatencyMs: {
    observe: scheduleLatencyObserveMock,
  },
}));

describe("ScheduleMaterializerService.materializeDueSchedules", () => {
  beforeEach(() => {
    computeNextRunAtMock.mockClear();
    scheduleMissIncMock.mockClear();
    scheduleLatencyObserveMock.mockClear();
  });

  it("materializes due telegram schedule and reroutes private chat binding to active group", async () => {
    const { ScheduleMaterializerService } = await import("../../src/services/scheduleMaterializerService.js");

    const botSchedulesRepository = {
      listDue: vi.fn(async () => [
        {
          id: "schedule-1",
          company_id: "company-1",
          channel_binding_id: "binding-private",
          name: "Daily Notifications",
          cron_expr: "0 9 * * *",
          timezone: "UTC",
          next_run_at: new Date(Date.now() - 10_000).toISOString(),
          payload: {
            template: "daily_summary",
          },
        },
      ]),
      markMaterialized: vi.fn(async () => undefined),
    };

    const channelBindingsRepository = {
      findById: vi.fn(async () => ({
        id: "binding-private",
        provider: "telegram",
        status: "active",
        metadata: { chatType: "private" },
      })),
      listByCompanyProvider: vi.fn(async () => [
        {
          id: "binding-private",
          provider: "telegram",
          status: "active",
          metadata: { chatType: "private" },
        },
        {
          id: "binding-group",
          provider: "telegram",
          status: "active",
          metadata: { chatType: "group" },
        },
      ]),
    };

    const runsRepository = {
      createRun: vi.fn(async () => ({ id: "run-1" })),
    };

    const queueService = {
      enqueueScheduledRun: vi.fn(async () => undefined),
    };

    const service = new ScheduleMaterializerService(
      botSchedulesRepository as never,
      channelBindingsRepository as never,
      runsRepository as never,
      queueService as never,
    );

    const created = await service.materializeDueSchedules();

    expect(created).toBe(1);
    expect(channelBindingsRepository.listByCompanyProvider).toHaveBeenCalledWith("company-1", "telegram");
    expect(runsRepository.createRun).toHaveBeenCalledTimes(1);
    expect(queueService.enqueueScheduledRun).toHaveBeenCalledWith(
      expect.objectContaining({
        channelBindingId: "binding-group",
        provider: "telegram",
        runId: "run-1",
        scheduleId: "schedule-1",
      }),
    );
    expect(botSchedulesRepository.markMaterialized).toHaveBeenCalledWith(
      "schedule-1",
      expect.any(String),
      "2030-01-01T00:00:00.000Z",
    );
    expect(scheduleLatencyObserveMock).toHaveBeenCalledTimes(1);
  });

  it("marks schedule without creating run when binding is missing or inactive", async () => {
    const { ScheduleMaterializerService } = await import("../../src/services/scheduleMaterializerService.js");

    const botSchedulesRepository = {
      listDue: vi.fn(async () => [
        {
          id: "schedule-2",
          company_id: "company-1",
          channel_binding_id: "binding-missing",
          name: "Daily Notifications",
          cron_expr: "0 9 * * *",
          timezone: "UTC",
          next_run_at: new Date().toISOString(),
          payload: {},
        },
      ]),
      markMaterialized: vi.fn(async () => undefined),
    };

    const channelBindingsRepository = {
      findById: vi.fn(async () => null),
      listByCompanyProvider: vi.fn(),
    };

    const runsRepository = {
      createRun: vi.fn(),
    };

    const queueService = {
      enqueueScheduledRun: vi.fn(),
    };

    const service = new ScheduleMaterializerService(
      botSchedulesRepository as never,
      channelBindingsRepository as never,
      runsRepository as never,
      queueService as never,
    );

    const created = await service.materializeDueSchedules();

    expect(created).toBe(0);
    expect(runsRepository.createRun).not.toHaveBeenCalled();
    expect(queueService.enqueueScheduledRun).not.toHaveBeenCalled();
    expect(botSchedulesRepository.markMaterialized).toHaveBeenCalledTimes(1);
  });

  it("increments miss metric for schedules that are late by more than 30 seconds", async () => {
    const { ScheduleMaterializerService } = await import("../../src/services/scheduleMaterializerService.js");

    const botSchedulesRepository = {
      listDue: vi.fn(async () => [
        {
          id: "schedule-3",
          company_id: "company-1",
          channel_binding_id: "binding-webchat",
          name: "Daily Notifications",
          cron_expr: "0 9 * * *",
          timezone: "UTC",
          next_run_at: new Date(Date.now() - 45_000).toISOString(),
          payload: {},
        },
      ]),
      markMaterialized: vi.fn(async () => undefined),
    };

    const channelBindingsRepository = {
      findById: vi.fn(async () => ({
        id: "binding-webchat",
        provider: "webchat",
        status: "active",
        metadata: null,
      })),
      listByCompanyProvider: vi.fn(),
    };

    const runsRepository = {
      createRun: vi.fn(),
    };

    const queueService = {
      enqueueScheduledRun: vi.fn(),
    };

    const service = new ScheduleMaterializerService(
      botSchedulesRepository as never,
      channelBindingsRepository as never,
      runsRepository as never,
      queueService as never,
    );

    const created = await service.materializeDueSchedules();

    expect(created).toBe(0);
    expect(scheduleMissIncMock).toHaveBeenCalledTimes(1);
    expect(runsRepository.createRun).not.toHaveBeenCalled();
    expect(queueService.enqueueScheduledRun).not.toHaveBeenCalled();
  });
});

