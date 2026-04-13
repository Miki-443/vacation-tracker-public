import type { OutgoingMessage } from "../contracts/messages.js";
import { logger } from "../telemetry/logger.js";
import type { ChannelAdapter } from "./channelAdapter.js";
import { randomUUID } from "node:crypto";

export class WebchatAdapter implements ChannelAdapter {
  readonly provider = "webchat" as const;

  async deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }> {
    logger.info(
      {
        provider: this.provider,
        channelId: message.channelId,
        conversationId: message.conversationId,
      },
      "webchat deliver placeholder",
    );
    return { externalMessageId: randomUUID() };
  }
}
