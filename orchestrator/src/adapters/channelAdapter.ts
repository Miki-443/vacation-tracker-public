import type { OutgoingMessage } from "../contracts/messages.js";

export interface ChannelAdapter {
  readonly provider: "webchat" | "telegram" | "slack" | "teams";
  deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }>;
}

