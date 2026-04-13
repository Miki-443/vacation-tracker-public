import { describe, expect, it, vi } from "vitest";

import { BotInvokeService } from "../../src/services/botInvokeService.js";

describe("BotInvokeService.invoke", () => {
  it("creates a queued run and enqueues bot invoke job", async () => {
    const runsRepository = {
      createRun: vi.fn(async () => ({ id: "run-123" })),
    };

    const queueService = {
      enqueueBotInvoke: vi.fn(async () => undefined),
    };

    const service = new BotInvokeService(runsRepository as never, queueService as never);

    const result = await service.invoke(
      {
        companyId: "11111111-1111-1111-1111-111111111111",
        provider: "telegram",
        channelBindingId: "22222222-2222-2222-2222-222222222222",
        actorId: "actor-1",
        reason: "manual check",
      },
      "corr-1",
    );

    expect(result).toEqual({ runId: "run-123" });
    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "bot",
        triggerType: "manual_invoke",
        companyId: "11111111-1111-1111-1111-111111111111",
        provider: "telegram",
        channelBindingId: "22222222-2222-2222-2222-222222222222",
        correlationId: "corr-1",
      }),
    );
    expect(queueService.enqueueBotInvoke).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: "11111111-1111-1111-1111-111111111111",
        runId: "run-123",
        channelBindingId: "22222222-2222-2222-2222-222222222222",
        reason: "manual check",
      }),
    );
  });
});

