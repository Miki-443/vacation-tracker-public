import type { OutgoingMessage } from "../contracts/messages.js";
import { logger } from "../telemetry/logger.js";
import type { ChannelAdapter } from "./channelAdapter.js";
import { IntegrationSecretsRepository } from "../infra/repositories/integrationSecretsRepository.js";
import { ChannelBindingsRepository } from "../infra/repositories/channelBindingsRepository.js";

type SlackApiResponse = {
  ok?: boolean;
  error?: string;
  ts?: string;
  channels?: Array<{
    id?: string;
    name?: string;
    is_archived?: boolean;
  }>;
};

export class SlackAdapter implements ChannelAdapter {
  readonly provider = "slack" as const;
  constructor(
    private readonly integrationSecretsRepository: IntegrationSecretsRepository,
    private readonly channelBindingsRepository: ChannelBindingsRepository,
  ) {}

  async deliver(message: OutgoingMessage): Promise<{ externalMessageId?: string }> {
    const botToken = await this.integrationSecretsRepository.getSecret({
      companyId: message.companyId,
      provider: "slack",
      channelBindingId: message.channelBindingId,
      secretKind: "bot_token",
    });
    if (!botToken) {
      throw new Error("Slack bot token is not configured for this binding.");
    }

    const initialAttempt = await this.postMessage(botToken, message.channelId, message.body);
    if (initialAttempt.ok) {
      logger.info(
        {
          provider: this.provider,
          channelId: message.channelId,
          bodySize: message.body.length,
        },
        "slack deliver success",
      );
      return { externalMessageId: initialAttempt.externalMessageId };
    }

    if (!this.shouldRetryWithChannelDiscovery(initialAttempt.errorCode)) {
      throw new Error(`Slack API error: ${initialAttempt.errorCode ?? "unknown_error"}`);
    }

    const discoveredChannel = await this.discoverFallbackChannel(botToken);
    if (!discoveredChannel) {
      throw new Error(`Slack API error: ${initialAttempt.errorCode ?? "unknown_error"}`);
    }

    const binding = await this.channelBindingsRepository.findById(message.channelBindingId);
    if (!binding) {
      throw new Error("Slack channel binding not found.");
    }

    const nextMetadata = {
      ...(binding.metadata ?? {}),
      channelId: discoveredChannel.id,
      channelName: discoveredChannel.name ?? null,
      channelConfigured: true,
      channelAutoDiscoveredAt: new Date().toISOString(),
    };
    await this.channelBindingsRepository.updateChannel(binding.id, discoveredChannel.id, nextMetadata);

    const retryAttempt = await this.postMessage(botToken, discoveredChannel.id, message.body);
    if (!retryAttempt.ok) {
      throw new Error(`Slack API error: ${retryAttempt.errorCode ?? "unknown_error"}`);
    }

    logger.info(
      {
        provider: this.provider,
        channelId: discoveredChannel.id,
        bodySize: message.body.length,
      },
      "slack deliver success after channel discovery",
    );
    return { externalMessageId: retryAttempt.externalMessageId };
  }

  private async postMessage(
    botToken: string,
    channelId: string,
    text: string,
  ): Promise<{ ok: boolean; externalMessageId?: string; errorCode?: string }> {
    const response = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        authorization: `Bearer ${botToken}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        channel: channelId,
        text,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as SlackApiResponse;
    if (!response.ok || payload.ok === false) {
      return {
        ok: false,
        errorCode: payload.error ?? `http_${response.status}`,
      };
    }
    const externalMessageId = payload.ts !== undefined ? String(payload.ts) : undefined;
    return {
      ok: true,
      externalMessageId,
    };
  }

  private shouldRetryWithChannelDiscovery(errorCode: string | undefined): boolean {
    return errorCode === "channel_not_found" || errorCode === "not_in_channel" || errorCode === "invalid_channel";
  }

  private async discoverFallbackChannel(
    botToken: string,
  ): Promise<{ id: string; name: string | null } | null> {
    const response = await fetch(
      "https://slack.com/api/users.conversations?types=public_channel,private_channel&exclude_archived=true&limit=200",
      {
        method: "GET",
        headers: {
          authorization: `Bearer ${botToken}`,
        },
      },
    );
    const payload = (await response.json().catch(() => ({}))) as SlackApiResponse;
    if (!response.ok || payload.ok === false || !Array.isArray(payload.channels)) {
      return null;
    }
    const candidates = payload.channels.filter((entry) => entry.id && !entry.is_archived);
    if (candidates.length === 0) {
      return null;
    }
    const preferred =
      candidates.find((entry) => typeof entry.name === "string" && entry.name.toLowerCase() === "general") ??
      candidates[0];
    return {
      id: String(preferred.id),
      name: preferred.name ? String(preferred.name) : null,
    };
  }
}
