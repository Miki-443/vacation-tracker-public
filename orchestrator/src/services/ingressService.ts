import { createHash, randomUUID } from "node:crypto";

import type { IncomingEvent } from "../contracts/events.js";
import { env } from "../config/env.js";
import { ChannelBindingsRepository } from "../infra/repositories/channelBindingsRepository.js";
import { ConversationsRepository } from "../infra/repositories/conversationsRepository.js";
import { IdempotencyRepository } from "../infra/repositories/idempotencyRepository.js";
import { MessagesRepository } from "../infra/repositories/messagesRepository.js";
import { RunsRepository } from "../infra/repositories/runsRepository.js";
import { QueueService } from "../infra/queue.js";

type HandleEventInput = {
  event: IncomingEvent;
  idempotencyKey?: string;
  correlationId: string;
  skipIdempotency?: boolean;
};

export class IngressService {
  constructor(
    private readonly channelBindingsRepository: ChannelBindingsRepository,
    private readonly conversationsRepository: ConversationsRepository,
    private readonly messagesRepository: MessagesRepository,
    private readonly runsRepository: RunsRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly queueService: QueueService,
  ) {}

  async handleEvent(input: HandleEventInput): Promise<{ accepted: boolean; duplicated: boolean; runId?: string; reason?: string }> {
    let binding = await this.channelBindingsRepository.findActiveByProviderChannel(
      input.event.source,
      input.event.channel.id,
    );
    if (!binding && input.event.source === "slack") {
      const teamId =
        typeof input.event.metadata?.teamId === "string"
          ? input.event.metadata.teamId
          : null;
      if (teamId) {
        binding = await this.channelBindingsRepository.findActiveSlackByTeamId(teamId);
      }
    }
    if (!binding) {
      return {
        accepted: false,
        duplicated: false,
        reason: "No active channel binding for provider/channel.",
      };
    }

    if (!input.skipIdempotency) {
      const effectiveIdempotencyKey = input.idempotencyKey ?? `${input.event.source}:${input.event.id}`;
      const fingerprint = this.fingerprintEvent(input.event);
      const reservation = await this.idempotencyRepository.reserve({
        provider: input.event.source,
        key: effectiveIdempotencyKey,
        fingerprint,
        companyId: binding.company_id,
      });
      if (reservation === "duplicate") {
        return {
          accepted: true,
          duplicated: true,
        };
      }
    }

    const threadId = input.event.channel.threadId ?? input.event.channel.id;
    const conversation = await this.conversationsRepository.ensureConversation({
      companyId: binding.company_id,
      channelBindingId: binding.id,
      externalThreadId: threadId,
    });

    const inboundMessage = await this.messagesRepository.createMessage({
      companyId: binding.company_id,
      conversationId: conversation.id,
      channelBindingId: binding.id,
      direction: "inbound",
      externalMessageId: input.event.message.id,
      actorId: input.event.actor.id,
      actorName: input.event.actor.displayName,
      body: input.event.message.text,
      rawPayload: input.event as unknown as Record<string, unknown>,
      correlationId: input.correlationId,
    });

    const mode = this.resolveMode(input.event);
    const triggerType = mode === "assistant" ? "mention" : "manual_invoke";
    const run = await this.runsRepository.createRun({
      mode,
      triggerType,
      status: "queued",
      provider: input.event.source,
      companyId: binding.company_id,
      channelBindingId: binding.id,
      conversationId: conversation.id,
      correlationId: input.correlationId,
      sourceEventId: input.event.id,
      inputMessageId: inboundMessage.id,
    });

    await this.queueService.enqueueIngressEvent(input.event, {
      maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
      runId: run.id,
      companyId: binding.company_id,
    });

    return {
      accepted: true,
      duplicated: false,
      runId: run.id,
    };
  }

  private fingerprintEvent(event: IncomingEvent): string {
    return createHash("sha256").update(JSON.stringify(event)).digest("hex");
  }

  private resolveMode(event: IncomingEvent): "bot" | "assistant" {
    const telegramHandle = `@${env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME}`.toLowerCase();
    const assistantHandle = env.ORCHESTRATOR_ASSISTANT_HANDLE.toLowerCase();
    const telegramAlias = telegramHandle.endsWith("_bot") ? telegramHandle.slice(0, -4) : null;
    const knownHandles = [assistantHandle, telegramHandle, telegramAlias].filter((entry): entry is string => Boolean(entry));

    const messageText = event.message.text.toLowerCase();
    const mentions = event.message.mentions.map((entry) => entry.value.toLowerCase());
    const hasKnownHandle =
      knownHandles.some((handle) => mentions.includes(handle)) ||
      knownHandles.some((handle) => messageText.includes(handle));
    const slackEventType =
      typeof event.message.metadata?.slackEventType === "string"
        ? event.message.metadata.slackEventType
        : null;
    const isSlackThreadReply =
      event.source === "slack" &&
      typeof event.channel.threadId === "string" &&
      event.channel.threadId.length > 0 &&
      event.channel.threadId !== event.message.id;
    const telegramChatType =
      typeof event.message.metadata?.chatType === "string"
        ? event.message.metadata.chatType
        : null;
    const telegramReplyToBot = event.message.metadata?.replyToBot === true;

    if (event.source === "slack" && slackEventType === "app_mention") {
      return "assistant";
    }

    if (event.source === "slack" && slackEventType === "message" && isSlackThreadReply) {
      return "assistant";
    }

    if (event.source === "slack" && hasKnownHandle) {
      return "assistant";
    }

    if (event.source === "telegram" && telegramChatType === "private") {
      return "assistant";
    }

    if (event.source === "telegram" && telegramReplyToBot) {
      return "assistant";
    }

    if (event.source === "telegram" && hasKnownHandle) {
      return "assistant";
    }
    return "bot";
  }
}

export const createCorrelationId = () => randomUUID();
