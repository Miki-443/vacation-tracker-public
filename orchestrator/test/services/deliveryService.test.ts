import { describe, expect, it, vi } from "vitest";

const { deliveryTotalIncMock } = vi.hoisted(() => ({
  deliveryTotalIncMock: vi.fn(),
}));

vi.mock("../../src/telemetry/metrics.js", () => ({
  deliveryTotal: {
    inc: deliveryTotalIncMock,
  },
}));

import { DeliveryService } from "../../src/services/deliveryService.js";

describe("DeliveryService.deliver", () => {
  it("uses matching adapter and tracks delivered metric", async () => {
    deliveryTotalIncMock.mockClear();

    const adapter = {
      provider: "telegram" as const,
      deliver: vi.fn(async () => ({ externalMessageId: "ext-1" })),
    };

    const service = new DeliveryService([adapter] as never);
    const result = await service.deliver({
      id: "message-1",
      companyId: "11111111-1111-1111-1111-111111111111",
      channelBindingId: "22222222-2222-2222-2222-222222222222",
      provider: "telegram",
      channelId: "chat-1",
      body: "hello",
      metadata: undefined,
    });

    expect(result).toEqual({ externalMessageId: "ext-1" });
    expect(adapter.deliver).toHaveBeenCalledTimes(1);
    expect(deliveryTotalIncMock).toHaveBeenCalledWith({ provider: "telegram", outcome: "delivered" });
  });

  it("throws when adapter for provider is not configured", async () => {
    deliveryTotalIncMock.mockClear();

    const service = new DeliveryService([] as never);
    await expect(
      service.deliver({
        id: "message-2",
        companyId: "11111111-1111-1111-1111-111111111111",
        channelBindingId: "22222222-2222-2222-2222-222222222222",
        provider: "slack",
        channelId: "C1",
        body: "hello",
        metadata: undefined,
      }),
    ).rejects.toThrow("No adapter configured for provider 'slack'");

    expect(deliveryTotalIncMock).toHaveBeenCalledWith({ provider: "slack", outcome: "failed" });
  });
});
