import type { ChannelProvider } from "../contracts/events.js";
import type { OutgoingMessage } from "../contracts/messages.js";
import { deliveryTotal } from "../telemetry/metrics.js";
import type { ChannelAdapter } from "../adapters/channelAdapter.js";

export class DeliveryService {
  private readonly adapterByProvider: Record<ChannelProvider, ChannelAdapter>;

  constructor(adapters: ChannelAdapter[]) {
    this.adapterByProvider = adapters.reduce((acc, adapter) => {
      acc[adapter.provider] = adapter;
      return acc;
    }, {} as Record<ChannelProvider, ChannelAdapter>);
  }

  async deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }> {
    const adapter = this.adapterByProvider[message.provider];
    if (!adapter) {
      deliveryTotal.inc({ provider: message.provider, outcome: "failed" });
      throw new Error(`No adapter configured for provider '${message.provider}'`);
    }

    try {
      const result = await adapter.deliver(message);
      deliveryTotal.inc({ provider: message.provider, outcome: "delivered" });
      return result;
    } catch (error) {
      deliveryTotal.inc({ provider: message.provider, outcome: "failed" });
      throw error;
    }
  }
}

