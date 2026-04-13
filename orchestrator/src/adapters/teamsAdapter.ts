import type { OutgoingMessage } from "../contracts/messages.js";
import { logger } from "../telemetry/logger.js";
import type { ChannelAdapter } from "./channelAdapter.js";

export class TeamsAdapter implements ChannelAdapter {
  readonly provider = "teams" as const;

  async deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }> {
    logger.info(
      {
        provider: this.provider,
        channelId: message.channelId,
      },
      "teams deliver placeholder",
    );
    return {};
  }
}

