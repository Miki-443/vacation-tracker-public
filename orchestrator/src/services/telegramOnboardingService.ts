import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { env } from "../config/env.js";
import { parseTelegramUpdate, type TelegramMessage, type TelegramUpdate } from "../contracts/telegram.js";
import type { IncomingEvent } from "../contracts/events.js";
import { ChannelBindingsRepository } from "../infra/repositories/channelBindingsRepository.js";
import { IdempotencyRepository } from "../infra/repositories/idempotencyRepository.js";
import { IntegrationLinkTokensRepository, type IntegrationLinkAction } from "../infra/repositories/integrationLinkTokensRepository.js";
import { IntegrationSecretsRepository } from "../infra/repositories/integrationSecretsRepository.js";
import { TelegramIdentitiesRepository } from "../infra/repositories/telegramIdentitiesRepository.js";
import { logger } from "../telemetry/logger.js";
import { AccessService } from "./accessService.js";
import type { IngressService } from "./ingressService.js";

const ONE_TIME_TOKEN_JTI_SIZE = 16;
const ONE_TIME_TOKEN_SIG_SIZE = 22;

type AuthenticatedActor = {
  userId: string;
};

type TelegramHandleResult = {
  accepted: boolean;
  duplicated: boolean;
  runId?: string;
  reason?: string;
};

const asText = (value: unknown) => (value === undefined || value === null ? null : String(value));

const truncate = (value: string, size: number) => {
  if (value.length <= size) {
    return value;
  }
  return value.slice(0, size);
};

export class TelegramOnboardingService {
  constructor(
    private readonly integrationLinkTokensRepository: IntegrationLinkTokensRepository,
    private readonly telegramIdentitiesRepository: TelegramIdentitiesRepository,
    private readonly channelBindingsRepository: ChannelBindingsRepository,
    private readonly integrationSecretsRepository: IntegrationSecretsRepository,
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly accessService: AccessService,
    private readonly ingressService: IngressService,
  ) {}

  async createConnectLink(input: { companyId: string; actor: AuthenticatedActor }): Promise<{ deepLink: string; expiresAt: string }> {
    this.assertLinkSecretConfigured();
    const issued = await this.issueToken({
      action: "connect_private",
      companyId: input.companyId,
      requestedByUserId: input.actor.userId,
      requestedByTelegramUserId: null,
      targetChatId: null,
      payload: {},
    });
    return {
      deepLink: this.buildDeepLink(`conn_${issued.token}`),
      expiresAt: issued.expiresAt,
    };
  }

  async handleUpdate(payload: unknown, correlationId: string): Promise<TelegramHandleResult> {
    const update = parseTelegramUpdate(payload);
    const message = update.message ?? update.edited_message;
    if (!message) {
      return { accepted: true, duplicated: false, reason: "No message in update." };
    }

    const idempotencyKey = `telegram-update:${update.update_id}`;
    const reservation = await this.idempotencyRepository.reserve({
      provider: "telegram",
      key: idempotencyKey,
      fingerprint: this.fingerprintUpdate(update),
      companyId: null,
    });
    if (reservation === "duplicate") {
      return { accepted: true, duplicated: true };
    }

    const text = (message.text ?? "").trim();
    if (text.startsWith("/")) {
      await this.handleCommand(message, text);
      return { accepted: true, duplicated: false, reason: "Command handled." };
    }

    const event = this.toIncomingEvent(update, message);
    const result = await this.ingressService.handleEvent({
      event,
      idempotencyKey,
      correlationId,
      skipIdempotency: true,
    });

    if (!result.accepted) {
      await this.sendUnboundHint(message);
    }
    return result;
  }

  private fingerprintUpdate(update: TelegramUpdate): string {
    return createHash("sha256").update(JSON.stringify(update)).digest("hex");
  }

  private toIncomingEvent(update: TelegramUpdate, message: TelegramMessage): IncomingEvent {
    const text = message.text ?? "";
    const mentions =
      message.entities
        ?.filter((entity) => entity.type === "mention" && entity.length > 1)
        .map((entity) => {
          const start = Math.max(0, entity.offset);
          const end = Math.min(text.length, entity.offset + entity.length);
          return {
            value: text.slice(start, end),
            kind: "handle" as const,
          };
        }) ?? [];

    const occurredAt = new Date(message.date * 1000).toISOString();
    const displayName = [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" ");
    const actorName = message.from?.username ?? (displayName || `telegram:${message.from?.id ?? "unknown"}`);

    return {
      id: `telegram:${update.update_id}`,
      source: "telegram",
      occurredAt,
      channel: {
        id: String(message.chat.id),
        type: message.chat.type,
        threadId: String(message.chat.id),
      },
      actor: {
        id: String(message.from?.id ?? message.chat.id),
        displayName: actorName,
      },
      message: {
        id: String(message.message_id),
        text,
        mentions,
        metadata: {
          chatType: message.chat.type,
          replyToBot: message.reply_to_message?.from?.is_bot === true,
          replyToMessageId:
            message.reply_to_message?.message_id !== undefined
              ? String(message.reply_to_message.message_id)
              : null,
        },
      },
      metadata: {
        updateId: update.update_id,
      },
    };
  }

  private async handleCommand(message: TelegramMessage, text: string): Promise<void> {
    const fromId = asText(message.from?.id);
    const [commandPart, ...restParts] = text.split(/\s+/);
    const command = commandPart.split("@")[0]?.toLowerCase() ?? "";
    const argument = restParts.join(" ").trim();

    switch (command) {
      case "/start":
        await this.handleStart(message, argument, fromId);
        return;
      case "/help":
        await this.sendMessage(
          String(message.chat.id),
          "Commands: /start, /help, /status, /link, /unlink\nUse Connect Telegram in the web app first, then use /link in a group.",
        );
        return;
      case "/status":
        await this.handleStatus(message, fromId);
        return;
      case "/link":
        await this.handleGroupLinkRequest(message, fromId);
        return;
      case "/unlink":
        await this.handleUnlink(message, fromId);
        return;
      default:
        await this.sendMessage(
          String(message.chat.id),
          "Unknown command. Use /help to see available commands.",
        );
    }
  }

  private async handleStart(message: TelegramMessage, argument: string, fromId: string | null): Promise<void> {
    if (!argument) {
      await this.sendMessage(
        String(message.chat.id),
        "Welcome to Minimal Time Off bot.\nOpen the web app -> Automation -> Connect Telegram to securely link this chat.",
      );
      return;
    }

    if (!fromId) {
      await this.sendMessage(String(message.chat.id), "Telegram user identity is required for onboarding.");
      return;
    }

    if (argument.startsWith("conn_")) {
      await this.completePrivateConnect(message, fromId, argument.slice("conn_".length));
      return;
    }
    if (argument.startsWith("linkgrp_")) {
      await this.completeGroupConnect(message, fromId, argument.slice("linkgrp_".length));
      return;
    }

    await this.sendMessage(String(message.chat.id), "Invalid onboarding link. Please request a new one from the web app.");
  }

  private async completePrivateConnect(message: TelegramMessage, telegramUserId: string, token: string): Promise<void> {
    if (message.chat.type !== "private") {
      await this.sendMessage(String(message.chat.id), "Open the connect URL in private chat with the bot.");
      return;
    }

    const consume = await this.consumeToken("connect_private", token);
    if (!consume) {
      await this.sendMessage(
        String(message.chat.id),
        "This connect link is invalid, expired, or already used. Please request a new one in the web app.",
      );
      return;
    }

    const privateChatId = String(message.chat.id);
    const chatTitle = this.chatTitle(message);
    const binding = await this.channelBindingsRepository.upsertBinding({
      companyId: consume.company_id,
      provider: "telegram",
      externalChannelId: privateChatId,
      status: "active",
      metadata: {
        chatType: "private",
        chatTitle,
        linkedByAppUserId: consume.requested_by_user_id,
        linkedByTelegramUserId: telegramUserId,
        linkMethod: "conn_token",
      },
    });

    await this.integrationSecretsRepository.upsertSecret({
      companyId: consume.company_id,
      provider: "telegram",
      channelBindingId: binding.id,
      secretKind: "bot_token",
      plaintext: this.botToken(),
      actorId: consume.requested_by_user_id,
    });

    await this.telegramIdentitiesRepository.upsertIdentity({
      companyId: consume.company_id,
      appUserId: consume.requested_by_user_id,
      telegramUserId,
      privateChatId,
      username: message.from?.username ?? null,
      firstName: message.from?.first_name ?? null,
      lastName: message.from?.last_name ?? null,
    });

    await this.sendMessage(
      privateChatId,
      "Telegram connected successfully.\nNow add the bot to your group and run /link there to bind the group to this workspace.",
    );
  }

  private async completeGroupConnect(message: TelegramMessage, telegramUserId: string, token: string): Promise<void> {
    if (message.chat.type !== "private") {
      await this.sendMessage(String(message.chat.id), "Open the group-link URL in private chat with the bot.");
      return;
    }

    const consume = await this.consumeToken("link_group", token, telegramUserId);
    if (!consume) {
      await this.sendMessage(
        String(message.chat.id),
        "This group-link token is invalid, expired, or already used. Run /link in the target group again.",
      );
      return;
    }

    if (!consume.target_chat_id) {
      await this.sendMessage(String(message.chat.id), "Missing target group info in token.");
      return;
    }

    const expectedTelegramUserId = consume.requested_by_tg_user_id;
    if (!expectedTelegramUserId || expectedTelegramUserId !== telegramUserId) {
      await this.sendMessage(String(message.chat.id), "This token belongs to another Telegram user.");
      return;
    }

    const metadata = consume.payload ?? {};
    const binding = await this.channelBindingsRepository.upsertBinding({
      companyId: consume.company_id,
      provider: "telegram",
      externalChannelId: consume.target_chat_id,
      status: "active",
      metadata: {
        chatType: asText(metadata.chatType) ?? "group",
        chatTitle: asText(metadata.chatTitle) ?? "Telegram Group",
        linkedByAppUserId: consume.requested_by_user_id,
        linkedByTelegramUserId: telegramUserId,
        linkMethod: "group_link_token",
      },
    });

    await this.integrationSecretsRepository.upsertSecret({
      companyId: consume.company_id,
      provider: "telegram",
      channelBindingId: binding.id,
      secretKind: "bot_token",
      plaintext: this.botToken(),
      actorId: consume.requested_by_user_id,
    });

    await this.sendMessage(String(message.chat.id), "Group connected successfully. BOT notifications are now enabled for that group.");
  }

  private async handleStatus(message: TelegramMessage, fromId: string | null): Promise<void> {
    if (!fromId) {
      await this.sendMessage(String(message.chat.id), "Unable to identify Telegram user.");
      return;
    }
    const identities = await this.telegramIdentitiesRepository.listActiveByTelegramUserId(fromId);
    if (identities.length === 0) {
      await this.sendMessage(
        String(message.chat.id),
        "No connected workspaces found.\nOpen web app -> Automation -> Connect Telegram.",
      );
      return;
    }
    const lines = identities.map((entry) => `- Workspace ${truncate(entry.company_id, 8)}..., private chat ${entry.private_chat_id}`);
    await this.sendMessage(String(message.chat.id), `Connected workspaces:\n${lines.join("\n")}`);
  }

  private async handleGroupLinkRequest(message: TelegramMessage, fromId: string | null): Promise<void> {
    if (message.chat.type !== "group" && message.chat.type !== "supergroup") {
      await this.sendMessage(String(message.chat.id), "Use /link inside the target Telegram group.");
      return;
    }
    if (!fromId) {
      await this.sendMessage(String(message.chat.id), "Unable to identify Telegram user.");
      return;
    }

    const identities = await this.telegramIdentitiesRepository.listActiveByTelegramUserId(fromId);
    if (identities.length === 0) {
      await this.sendMessage(
        String(message.chat.id),
        "This Telegram account is not linked to any workspace. Use Connect Telegram in the web app first.",
      );
      return;
    }
    if (identities.length > 1) {
      await this.sendMessage(
        String(message.chat.id),
        "Multiple workspace links found. Open Connect Telegram from the intended workspace and retry.",
      );
      return;
    }

    const identity = identities[0];
    const access = await this.accessService.resolveCompanyAccess(identity.company_id, identity.app_user_id, null);
    if (!access?.canWrite) {
      await this.sendMessage(String(message.chat.id), "Only moderator/admin can link this group.");
      return;
    }

    const issued = await this.issueToken({
      action: "link_group",
      companyId: identity.company_id,
      requestedByUserId: identity.app_user_id,
      requestedByTelegramUserId: fromId,
      targetChatId: String(message.chat.id),
      payload: {
        chatType: message.chat.type,
        chatTitle: this.chatTitle(message),
      },
    });

    await this.sendMessage(
      String(message.chat.id),
      `Open this link in private chat with the bot to confirm group linking:\n${this.buildDeepLink(`linkgrp_${issued.token}`)}`,
    );
  }

  private async handleUnlink(message: TelegramMessage, fromId: string | null): Promise<void> {
    if (message.chat.type !== "group" && message.chat.type !== "supergroup") {
      await this.sendMessage(String(message.chat.id), "Use /unlink in a linked group chat.");
      return;
    }
    if (!fromId) {
      await this.sendMessage(String(message.chat.id), "Unable to identify Telegram user.");
      return;
    }

    const binding = await this.channelBindingsRepository.findActiveByProviderChannel("telegram", String(message.chat.id));
    if (!binding) {
      await this.sendMessage(String(message.chat.id), "This group is not linked.");
      return;
    }

    const identities = await this.telegramIdentitiesRepository.listActiveByTelegramUserId(fromId);
    const sameCompanyIdentity = identities.find((entry) => entry.company_id === binding.company_id);
    if (!sameCompanyIdentity) {
      await this.sendMessage(String(message.chat.id), "Only linked workspace moderators/admins can unlink this group.");
      return;
    }

    const access = await this.accessService.resolveCompanyAccess(binding.company_id, sameCompanyIdentity.app_user_id, null);
    if (!access?.canWrite) {
      await this.sendMessage(String(message.chat.id), "Only moderator/admin can unlink this group.");
      return;
    }

    await this.channelBindingsRepository.updateStatus(binding.id, "disabled");
    await this.integrationSecretsRepository.removeByBinding(binding.company_id, "telegram", binding.id);
    await this.sendMessage(String(message.chat.id), "Group disconnected.");
  }

  private async sendUnboundHint(message: TelegramMessage): Promise<void> {
    const chatId = String(message.chat.id);
    if (message.chat.type === "private") {
      await this.sendMessage(chatId, "This chat is not linked to a workspace yet. Use Connect Telegram in the web app.");
      return;
    }
    await this.sendMessage(chatId, "This group is not linked. Ask a moderator/admin to run /link in this group.");
  }

  private async sendMessage(chatId: string, text: string): Promise<void> {
    const token = env.ORCHESTRATOR_TELEGRAM_BOT_TOKEN;
    if (!token) {
      logger.warn({ chatId }, "telegram bot token is missing; skipping bot response");
      return;
    }

    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    });

    if (!response.ok) {
      logger.warn({ chatId, status: response.status }, "failed to send telegram onboarding message");
    }
  }

  private botToken(): string {
    if (!env.ORCHESTRATOR_TELEGRAM_BOT_TOKEN) {
      throw new Error("Telegram bot token is not configured.");
    }
    return env.ORCHESTRATOR_TELEGRAM_BOT_TOKEN;
  }

  private assertLinkSecretConfigured(): void {
    if (!env.ORCHESTRATOR_TELEGRAM_BOT_TOKEN) {
      throw new Error("Telegram bot token is not configured.");
    }
    if (!env.ORCHESTRATOR_TELEGRAM_LINK_SECRET) {
      throw new Error("Telegram link secret is not configured.");
    }
    if (!env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME) {
      throw new Error("Telegram bot username is not configured.");
    }
  }

  private buildDeepLink(startPayload: string): string {
    this.assertLinkSecretConfigured();
    return `https://t.me/${env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME}?start=${encodeURIComponent(startPayload)}`;
  }

  private async issueToken(input: {
    action: IntegrationLinkAction;
    companyId: string;
    requestedByUserId: string;
    requestedByTelegramUserId: string | null;
    targetChatId: string | null;
    payload: Record<string, unknown>;
  }): Promise<{ token: string; expiresAt: string }> {
    const secret = env.ORCHESTRATOR_TELEGRAM_LINK_SECRET;
    if (!secret) {
      throw new Error("Telegram link secret is not configured.");
    }

    const jti = randomBytes(ONE_TIME_TOKEN_JTI_SIZE).toString("base64url");
    const signature = createHmac("sha256", secret).update(`${input.action}:${jti}`).digest("base64url").slice(0, ONE_TIME_TOKEN_SIG_SIZE);
    const token = `${jti}${signature}`;
    const expiresAt = new Date(Date.now() + env.ORCHESTRATOR_TELEGRAM_LINK_TTL_MINUTES * 60_000).toISOString();

    await this.integrationLinkTokensRepository.create({
      action: input.action,
      companyId: input.companyId,
      requestedByUserId: input.requestedByUserId,
      requestedByTelegramUserId: input.requestedByTelegramUserId,
      targetChatId: input.targetChatId,
      jtiHash: createHash("sha256").update(token).digest("hex"),
      expiresAt,
      payload: input.payload,
    });

    return { token, expiresAt };
  }

  private async consumeToken(action: IntegrationLinkAction, token: string, expectedTelegramUserId?: string) {
    if (!this.isSignedTokenValid(action, token)) {
      return null;
    }
    const jtiHash = createHash("sha256").update(token).digest("hex");
    return this.integrationLinkTokensRepository.consume({
      action,
      jtiHash,
      expectedRequestedByTelegramUserId: expectedTelegramUserId ?? null,
    });
  }

  private isSignedTokenValid(action: IntegrationLinkAction, token: string): boolean {
    const secret = env.ORCHESTRATOR_TELEGRAM_LINK_SECRET;
    if (!secret || token.length <= ONE_TIME_TOKEN_SIG_SIZE) {
      return false;
    }
    const jti = token.slice(0, token.length - ONE_TIME_TOKEN_SIG_SIZE);
    const signature = token.slice(token.length - ONE_TIME_TOKEN_SIG_SIZE);
    const expected = createHmac("sha256", secret).update(`${action}:${jti}`).digest("base64url").slice(0, ONE_TIME_TOKEN_SIG_SIZE);
    const receivedBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (receivedBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return timingSafeEqual(receivedBuffer, expectedBuffer);
  }

  private chatTitle(message: TelegramMessage): string {
    return (
      message.chat.title ??
      [message.chat.first_name, message.chat.last_name].filter(Boolean).join(" ") ??
      message.chat.username ??
      `chat:${message.chat.id}`
    );
  }
}
