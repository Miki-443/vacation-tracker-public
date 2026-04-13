import type { OutgoingMessage } from "../contracts/messages.js";
import { logger } from "../telemetry/logger.js";
import type { ChannelAdapter } from "./channelAdapter.js";
import { IntegrationSecretsRepository } from "../infra/repositories/integrationSecretsRepository.js";

export class TelegramAdapter implements ChannelAdapter {
  readonly provider = "telegram" as const;
  constructor(private readonly integrationSecretsRepository: IntegrationSecretsRepository) {}

  async deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }> {
    const botToken = await this.integrationSecretsRepository.getSecret({
      companyId: message.companyId,
      provider: "telegram",
      channelBindingId: message.channelBindingId,
      secretKind: "bot_token",
    });
    if (!botToken) {
      throw new Error("Telegram token is not configured for this binding.");
    }

    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        chat_id: message.channelId,
        text: message.body,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || payload.ok === false) {
      throw new Error(`Telegram API error: ${JSON.stringify(payload)}`);
    }

    const result = (payload.result as Record<string, unknown> | undefined) ?? {};
    const externalMessageId =
      result.message_id !== undefined ? String(result.message_id) : undefined;

    logger.info(
      {
        provider: this.provider,
        channelId: message.channelId,
        bodySize: message.body.length,
      },
      "telegram deliver success",
    );
    return { externalMessageId };
  }
}
