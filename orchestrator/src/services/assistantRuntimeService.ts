import { randomUUID } from "node:crypto";

import { env } from "../config/env.js";
import {
  assistantPendingActionPayloadSchema,
  type AssistantPendingActionPayload,
  type AssistantResolvedOperation,
} from "../contracts/assistant.js";
import { incomingEventSchema, type IncomingEvent } from "../contracts/events.js";
import { ChannelBindingsRepository, type ChannelBindingRecord } from "../infra/repositories/channelBindingsRepository.js";
import { DeliveryJobsRepository } from "../infra/repositories/deliveryJobsRepository.js";
import { MessagesRepository } from "../infra/repositories/messagesRepository.js";
import { BotProfilesRepository } from "../infra/repositories/botProfilesRepository.js";
import { PendingActionsRepository } from "../infra/repositories/pendingActionsRepository.js";
import { RunsRepository } from "../infra/repositories/runsRepository.js";
import { ToolAuditRepository } from "../infra/repositories/toolAuditRepository.js";
import { logger } from "../telemetry/logger.js";
import {
  assistantCommandsTotal,
  deliveryProviderFailTotal,
  llmCallsTotal,
  llmTokensTotal,
} from "../telemetry/metrics.js";
import { AssistantExecutionService } from "./assistantExecutionService.js";
import { AssistantPlannerService } from "./assistantPlannerService.js";
import { AssistantQuotaService } from "./assistantQuotaService.js";
import { AssistantResolverService } from "./assistantResolverService.js";
import { AssistantSqlCompilerService } from "./assistantSqlCompilerService.js";
import { DeliveryService } from "./deliveryService.js";
import { detectLanguage, parseConfirmDecision } from "./assistantText.js";

type AssistantExecutionMode = "shadow" | "write";

type AssistantRuntimeDependencies = {
  runsRepository: RunsRepository;
  botProfilesRepository: BotProfilesRepository;
  pendingActionsRepository: PendingActionsRepository;
  channelBindingsRepository: ChannelBindingsRepository;
  messagesRepository: MessagesRepository;
  deliveryJobsRepository: DeliveryJobsRepository;
  deliveryService: DeliveryService;
  toolAuditRepository: ToolAuditRepository;
  plannerService: AssistantPlannerService;
  resolverService: AssistantResolverService;
  sqlCompilerService: AssistantSqlCompilerService;
  executionService: AssistantExecutionService;
  quotaService: AssistantQuotaService;
};

type HandleIngressAssistantInput = {
  runId: string;
  companyId: string;
  event: unknown;
};

const DEFAULT_TOKEN_LIMIT = 100_000;

const asString = (value: unknown): string | null => (typeof value === "string" && value.trim().length > 0 ? value : null);

const asObject = (value: unknown): Record<string, unknown> => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
};

const asExecutionMode = (value: unknown): AssistantExecutionMode | null =>
  value === "shadow" || value === "write" ? value : null;

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
};

const lower = (value: string) => value.toLowerCase();

const toLanguage = (value: string) => value.toLowerCase().startsWith("ru") ? "ru" : "en";

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class AssistantRuntimeService {
  constructor(private readonly deps: AssistantRuntimeDependencies) {}

  async handleIngressEvent(input: HandleIngressAssistantInput): Promise<void> {
    let companyId = input.companyId;
    let runId = input.runId;

    try {
      const event = incomingEventSchema.parse(input.event);
      companyId = input.companyId;
      runId = input.runId;

      const run = await this.deps.runsRepository.getRun(runId);
      if (!run) {
        throw new Error("Run not found for assistant ingress event.");
      }

      const channelBindingId = asString(run.channel_binding_id);
      const conversationId = asString(run.conversation_id);
      if (!channelBindingId || !conversationId) {
        throw new Error("Assistant run is missing channel binding or conversation context.");
      }

      const binding = await this.deps.channelBindingsRepository.findById(channelBindingId);
      if (!binding || binding.company_id !== companyId) {
        throw new Error("Channel binding not found for assistant run.");
      }
      const targetChannelId = event.channel.id;

      await this.deps.runsRepository.updateStatus(runId, "running");
      await this.deps.runsRepository.appendStep(runId, {
        companyId,
        stepType: "router",
        status: "ok",
        request: {
          provider: event.source,
          actorId: event.actor.id,
          messageId: event.message.id,
          sourceEventId: event.id,
        },
        response: {
          mode: "assistant",
        },
      });

      if (event.source !== "telegram" && event.source !== "slack") {
        assistantCommandsTotal.inc({ outcome: "unsupported_provider" });
        await this.deps.runsRepository.appendStep(runId, {
          companyId,
          stepType: "system",
          status: "ok",
          response: {
            message: "Assistant v1 accepts only Telegram and Slack events.",
          },
        });
        await this.deps.runsRepository.updateStatus(runId, "completed", { finished: true });
        return;
      }

      const profile = await this.deps.botProfilesRepository.getByCompany(companyId);
      const profileSettings = asObject(profile?.settings);
      const assistantEnabled = profile?.assistant_enabled !== false && profile?.mode !== "bot";
      if (!assistantEnabled) {
        assistantCommandsTotal.inc({ outcome: "assistant_disabled" });
        await this.deps.runsRepository.appendStep(runId, {
          companyId,
          stepType: "system",
          status: "ok",
          response: {
            message: "Assistant is disabled for this company profile.",
          },
        });
        await this.deps.runsRepository.updateStatus(runId, "completed", { finished: true });
        return;
      }

      const timezone = asString(profileSettings.assistantTimezone) ?? "UTC";
      const tokenLimit = Math.max(256, Math.floor(asNumber(profileSettings.aiTokenLimit) ?? DEFAULT_TOKEN_LIMIT));
      const executionMode =
        asExecutionMode(profileSettings.assistantExecutionMode) ?? env.ORCHESTRATOR_ASSISTANT_EXECUTION_MODE;

      const mentionHandles = this.buildMentionHandles(profile?.assistant_handle);
      const messageText = this.stripMentions(event.message.text, mentionHandles);
      const language = toLanguage(detectLanguage(messageText));
      const isMention = this.isMentionEvent(event, mentionHandles);
      const isReplyToBot = event.source === "telegram" && event.message.metadata?.replyToBot === true;
      const isTelegramPrivateChat = event.source === "telegram" && event.message.metadata?.chatType === "private";
      const isSlackThreadReply =
        event.source === "slack" &&
        typeof event.channel.threadId === "string" &&
        event.channel.threadId.length > 0 &&
        event.channel.threadId !== event.message.id;

      const decision = parseConfirmDecision(messageText);
      if (decision !== "unknown") {
        if (!isMention && !isReplyToBot && !isTelegramPrivateChat && !isSlackThreadReply) {
          assistantCommandsTotal.inc({ outcome: "confirm_ignored" });
          await this.deps.runsRepository.appendStep(runId, {
            companyId,
            stepType: "system",
            status: "ok",
            response: {
              message: "Confirm token ignored because it was not a reply to bot and not a mention.",
            },
          });
          await this.deps.runsRepository.updateStatus(runId, "completed", { finished: true });
          return;
        }

        const handled = await this.handleConfirmation({
          runId,
          companyId,
          conversationId,
          binding,
          actorId: event.actor.id,
          decision,
          fallbackLanguage: language,
          targetChannelId,
        });

        if (handled) {
          return;
        }
      }

      const quotaCheck = await this.deps.quotaService.canUse(companyId, timezone, tokenLimit);
      if (!quotaCheck.allowed) {
        assistantCommandsTotal.inc({ outcome: "quota_exceeded" });
        const outputMessageId = await this.sendAssistantMessage({
          runId,
          companyId,
          binding,
          conversationId,
          targetChannelId,
          body:
            language === "ru"
              ? "AI quota exhausted for this month. Please ask a moderator to increase the limit."
              : "AI quota exhausted for this month. Please ask a moderator to increase the limit.",
        });

        await this.deps.runsRepository.appendStep(runId, {
          companyId,
          stepType: "system",
          status: "error",
          request: {
            tokenLimit,
            usage: quotaCheck.usage.totalTokens,
            monthBucket: quotaCheck.usage.monthBucket,
          },
          response: {
            blocked: true,
          },
        });

        await this.deps.runsRepository.updateStatus(runId, "completed", {
          outputMessageId,
          finished: true,
        });
        return;
      }

      const context = await this.deps.resolverService.loadContext(companyId);
      const conversationMessages = await this.deps.messagesRepository.listConversationMessages(
        companyId,
        conversationId,
        40,
      );
      const conversationTurns = this.buildConversationTurns(conversationMessages, event.actor.id);

      const plannerResult = await this.deps.plannerService.plan({
        messageText,
        provider: event.source,
        timezone,
        employeeNames: context.employees.map((entry) => entry.name),
        statusNames: context.statuses.filter((entry) => entry.deleted_at === null).map((entry) => entry.name),
        tagTypeNames: context.tagTypes.map((entry) => entry.name),
        tagNames: context.tags.map((entry) => entry.name),
        conversationTurns,
      });

      logger.info(
        {
          runId,
          companyId,
          model: plannerResult.model ?? "unknown",
          usedFallback: plannerResult.usedFallback ?? false,
          plannerOk: plannerResult.ok,
          plannerError: plannerResult.ok ? null : (plannerResult.error ?? "unknown"),
        },
        "assistant planner model call finished",
      );

      llmCallsTotal.inc({ model: plannerResult.model ?? "unknown", outcome: plannerResult.ok ? "ok" : "error" });
      if (plannerResult.promptTokens && plannerResult.promptTokens > 0) {
        llmTokensTotal.inc({ kind: "prompt" }, plannerResult.promptTokens);
      }
      if (plannerResult.completionTokens && plannerResult.completionTokens > 0) {
        llmTokensTotal.inc({ kind: "completion" }, plannerResult.completionTokens);
      }

      if ((plannerResult.promptTokens ?? 0) > 0 || (plannerResult.completionTokens ?? 0) > 0) {
        await this.deps.quotaService.registerUsage(
          companyId,
          timezone,
          plannerResult.promptTokens ?? 0,
          plannerResult.completionTokens ?? 0,
        );
      }

      await this.deps.runsRepository.appendStep(runId, {
        companyId,
        stepType: "model_call",
        status: plannerResult.ok ? "ok" : "error",
        request: {
          provider: event.source,
          timezone,
        },
        response: plannerResult.ok
          ? {
              model: plannerResult.model,
              usedFallback: plannerResult.usedFallback ?? false,
              promptTokens: plannerResult.promptTokens ?? 0,
              completionTokens: plannerResult.completionTokens ?? 0,
            }
          : {
              model: plannerResult.model,
              usedFallback: plannerResult.usedFallback ?? false,
              error: plannerResult.error,
            },
      });

      if (!plannerResult.ok || !plannerResult.plan) {
        assistantCommandsTotal.inc({ outcome: "llm_unavailable" });
        const outputMessageId = await this.sendAssistantMessage({
          runId,
          companyId,
          binding,
          conversationId,
          targetChannelId,
          body:
            language === "ru"
              ? "AI assistant is temporarily unavailable. Please try again."
              : "AI assistant is temporarily unavailable. Please try again.",
        });

        await this.deps.runsRepository.updateStatus(runId, "failed", {
          outputMessageId,
          errorCode: "LLM_UNAVAILABLE",
          errorMessage: plannerResult.error ?? "Planner call failed.",
          finished: true,
        });
        return;
      }

      const resolved = this.deps.resolverService.resolvePlan(
        plannerResult.plan,
        context,
        timezone,
        new Date(),
        messageText,
      );

      await this.deps.runsRepository.appendStep(runId, {
        companyId,
        stepType: "planner",
        status: "ok",
        request: {
          intent: plannerResult.plan.intent,
          operationCount: plannerResult.plan.operations.length,
        },
        response: {
          resultKind: resolved.kind,
          responseLanguage: resolved.responseLanguage,
        },
      });

      if (resolved.kind === "clarify" || resolved.kind === "reject") {
        assistantCommandsTotal.inc({ outcome: resolved.kind });
        const outputMessageId = await this.sendAssistantMessage({
          runId,
          companyId,
          binding,
          conversationId,
          targetChannelId,
          body: resolved.message,
        });

        await this.deps.runsRepository.updateStatus(runId, "completed", {
          outputMessageId,
          finished: true,
        });
        return;
      }

      const sqlStatements = this.deps.sqlCompilerService.compile(resolved.operations, companyId);

      await this.deps.toolAuditRepository.insert({
        companyId,
        runId,
        toolName: "assistant.plan_sql",
        action: "write",
        actorId: event.actor.id,
        targetTable: null,
        requestPayload: {
          executionMode,
          plan: plannerResult.plan,
          operations: resolved.operations,
        },
        responsePayload: {
          sqlStatements,
        },
        success: true,
      });

      await this.deps.runsRepository.appendStep(runId, {
        companyId,
        stepType: "tool_call",
        toolName: "assistant.plan_sql",
        status: "ok",
        response: {
          statementCount: sqlStatements.length,
          executionMode,
        },
      });

      if (executionMode === "shadow") {
        assistantCommandsTotal.inc({ outcome: "shadow" });
        const outputMessageId = await this.sendAssistantMessage({
          runId,
          companyId,
          binding,
          conversationId,
          targetChannelId,
          body: this.composeShadowMessage(resolved.operations, resolved.responseLanguage),
        });

        await this.deps.runsRepository.updateStatus(runId, "completed", {
          outputMessageId,
          finished: true,
        });
        return;
      }

      if (resolved.requiresConfirmation) {
        const pendingPayload = assistantPendingActionPayloadSchema.parse({
          companyId,
          runId,
          conversationId,
          responseLanguage: resolved.responseLanguage,
          operations: resolved.operations,
          sqlStatements,
        });

        const pending = await this.deps.pendingActionsRepository.createPendingAction({
          companyId,
          runId,
          conversationId,
          actorId: event.actor.id,
          actionType: "assistant_write",
          payload: pendingPayload as unknown as Record<string, unknown>,
        });

        assistantCommandsTotal.inc({ outcome: "awaiting_confirmation" });

        const outputMessageId = await this.sendAssistantMessage({
          runId,
          companyId,
          binding,
          conversationId,
          targetChannelId,
          body: this.composeConfirmationPrompt(resolved.operations, resolved.responseLanguage),
        });

        await this.deps.runsRepository.appendStep(runId, {
          companyId,
          stepType: "system",
          status: "ok",
          response: {
            pendingActionId: pending.id,
            expiresAt: pending.expiresAt,
          },
        });

        await this.deps.runsRepository.updateStatus(runId, "awaiting_confirmation", {
          outputMessageId,
        });
        return;
      }

      await this.applyResolvedOperations({
        runId,
        companyId,
        binding,
        conversationId,
        targetChannelId,
        actorId: event.actor.id,
        responseLanguage: resolved.responseLanguage,
        operations: resolved.operations,
        sqlStatements,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "assistant runtime failed";
      logger.error(
        {
          runId,
          companyId,
          error: message,
        },
        "assistant runtime failed",
      );

      assistantCommandsTotal.inc({ outcome: "runtime_error" });

      try {
        await this.deps.runsRepository.appendStep(runId, {
          companyId,
          stepType: "system",
          status: "error",
          error: message,
        });
        await this.deps.runsRepository.updateStatus(runId, "failed", {
          errorCode: "ASSISTANT_RUNTIME_ERROR",
          errorMessage: message,
          finished: true,
        });
      } catch (updateError) {
        logger.error(
          {
            runId,
            companyId,
            error: updateError instanceof Error ? updateError.message : "unknown",
          },
          "failed to mark assistant run as failed",
        );
      }
    }
  }

  private async handleConfirmation(input: {
    runId: string;
    companyId: string;
    conversationId: string;
    binding: ChannelBindingRecord;
    actorId: string;
    decision: "yes" | "no";
    fallbackLanguage: "ru" | "en";
    targetChannelId: string;
  }): Promise<boolean> {
    let pending = await this.deps.pendingActionsRepository.findLatestPendingAssistantAction(
      input.companyId,
      input.conversationId,
      input.actorId,
    );

    if (!pending && input.binding.provider === "slack") {
      pending = await this.deps.pendingActionsRepository.findLatestPendingAssistantActionForActor(
        input.companyId,
        input.actorId,
      );
    }

    if (!pending) {
      assistantCommandsTotal.inc({ outcome: "confirm_missing_pending" });
      const outputMessageId = await this.sendAssistantMessage({
        runId: input.runId,
        companyId: input.companyId,
        binding: input.binding,
        conversationId: input.conversationId,
        targetChannelId: input.targetChannelId,
        body:
          input.fallbackLanguage === "ru"
            ? "No pending command to confirm."
            : "No pending command to confirm.",
      });

      await this.deps.runsRepository.updateStatus(input.runId, "completed", {
        outputMessageId,
        finished: true,
      });
      return true;
    }

    const expiresAt = new Date(pending.expires_at).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      await this.deps.pendingActionsRepository.setStatus(pending.id, "expired");

      assistantCommandsTotal.inc({ outcome: "confirm_expired" });
      const outputMessageId = await this.sendAssistantMessage({
        runId: input.runId,
        companyId: input.companyId,
        binding: input.binding,
        conversationId: input.conversationId,
        targetChannelId: input.targetChannelId,
        body:
          input.fallbackLanguage === "ru"
            ? "Pending command has expired. Please send the command again."
            : "Pending command has expired. Please send the command again.",
      });

      await this.deps.runsRepository.updateStatus(input.runId, "completed", {
        outputMessageId,
        finished: true,
      });
      return true;
    }

    const parsedPayload = assistantPendingActionPayloadSchema.safeParse(pending.action_payload);
    if (!parsedPayload.success) {
      await this.deps.pendingActionsRepository.setStatus(pending.id, "failed");

      assistantCommandsTotal.inc({ outcome: "confirm_invalid_payload" });
      const outputMessageId = await this.sendAssistantMessage({
        runId: input.runId,
        companyId: input.companyId,
        binding: input.binding,
        conversationId: input.conversationId,
        targetChannelId: input.targetChannelId,
        body: "Pending command payload is invalid. Please send the command again.",
      });

      await this.deps.runsRepository.updateStatus(input.runId, "failed", {
        outputMessageId,
        errorCode: "PENDING_PAYLOAD_INVALID",
        errorMessage: "Failed to parse pending action payload.",
        finished: true,
      });
      return true;
    }

    const payload = parsedPayload.data;

    if (input.decision === "no") {
      await this.deps.pendingActionsRepository.setStatus(pending.id, "cancelled", input.actorId);

      assistantCommandsTotal.inc({ outcome: "confirm_cancelled" });
      const outputMessageId = await this.sendAssistantMessage({
        runId: input.runId,
        companyId: input.companyId,
        binding: input.binding,
        conversationId: input.conversationId,
        targetChannelId: input.targetChannelId,
        body:
          payload.responseLanguage.startsWith("ru")
            ? "Cancelled. No changes were applied."
            : "Cancelled. No changes were applied.",
      });

      await this.deps.runsRepository.updateStatus(input.runId, "cancelled", {
        outputMessageId,
        finished: true,
      });
      return true;
    }

    await this.deps.pendingActionsRepository.setStatus(pending.id, "confirmed", input.actorId);

    await this.applyResolvedOperations({
      runId: input.runId,
      companyId: input.companyId,
      binding: input.binding,
      conversationId: input.conversationId,
      targetChannelId: input.targetChannelId,
      actorId: input.actorId,
      responseLanguage: payload.responseLanguage,
      operations: payload.operations,
      sqlStatements: payload.sqlStatements,
      pendingActionId: pending.id,
    });

    return true;
  }

  private async applyResolvedOperations(input: {
    runId: string;
    companyId: string;
    binding: ChannelBindingRecord;
    conversationId: string;
    targetChannelId: string;
    actorId: string;
    responseLanguage: string;
    operations: AssistantResolvedOperation[];
    sqlStatements: string[];
    pendingActionId?: string;
  }): Promise<void> {
    await this.deps.runsRepository.appendStep(input.runId, {
      companyId: input.companyId,
      stepType: "tool_call",
      toolName: "assistant.apply_operations",
      status: "ok",
      request: {
        operationCount: input.operations.length,
      },
    });

    const execution = await this.deps.executionService.execute(input.companyId, input.operations);

    if (!execution.ok) {
      if (input.pendingActionId) {
        await this.deps.pendingActionsRepository.setStatus(input.pendingActionId, "failed");
      }

      await this.deps.toolAuditRepository.insert({
        companyId: input.companyId,
        runId: input.runId,
        pendingActionId: input.pendingActionId ?? null,
        toolName: "assistant.apply_operations",
        action: "write",
        actorId: input.actorId,
        requestPayload: {
          operations: input.operations,
          sqlStatements: input.sqlStatements,
        },
        success: false,
        errorMessage: execution.error ?? "assistant_apply_operations failed",
      });

      assistantCommandsTotal.inc({ outcome: "execution_error" });

      const outputMessageId = await this.sendAssistantMessage({
        runId: input.runId,
        companyId: input.companyId,
        binding: input.binding,
        conversationId: input.conversationId,
        targetChannelId: input.targetChannelId,
        body: "Could not apply the requested changes. Please try again.",
      });

      await this.deps.runsRepository.updateStatus(input.runId, "failed", {
        outputMessageId,
        errorCode: "ASSISTANT_APPLY_FAILED",
        errorMessage: execution.error ?? "assistant_apply_operations failed",
        finished: true,
      });
      return;
    }

    if (input.pendingActionId) {
      await this.deps.pendingActionsRepository.setStatus(input.pendingActionId, "executed");
    }

    await this.deps.toolAuditRepository.insert({
      companyId: input.companyId,
      runId: input.runId,
      pendingActionId: input.pendingActionId ?? null,
      toolName: "assistant.apply_operations",
      action: "write",
      actorId: input.actorId,
      requestPayload: {
        operations: input.operations,
        sqlStatements: input.sqlStatements,
      },
      responsePayload: execution.result ?? null,
      success: true,
    });

    assistantCommandsTotal.inc({ outcome: "executed" });

    const outputMessageId = await this.sendAssistantMessage({
      runId: input.runId,
      companyId: input.companyId,
      binding: input.binding,
      conversationId: input.conversationId,
      targetChannelId: input.targetChannelId,
      body: this.composeExecutionSuccessMessage(input.operations, input.responseLanguage),
    });

    await this.deps.runsRepository.updateStatus(input.runId, "completed", {
      outputMessageId,
      finished: true,
    });
  }

  private async sendAssistantMessage(input: {
    runId: string;
    companyId: string;
    binding: ChannelBindingRecord;
    conversationId: string;
    targetChannelId?: string;
    body: string;
  }): Promise<string> {
    const deliveryChannelId = input.targetChannelId ?? input.binding.external_channel_id;

    const deliveryJobId = await this.deps.deliveryJobsRepository.create({
      companyId: input.companyId,
      runId: input.runId,
      channelBindingId: input.binding.id,
      provider: input.binding.provider,
      idempotencyKey: `${input.runId}:${input.binding.provider}:${deliveryChannelId}:assistant`,
      payload: {
        body: input.body,
      },
    });

    try {
      const delivery = await this.deps.deliveryService.deliver({
        id: randomUUID(),
        companyId: input.companyId,
        channelBindingId: input.binding.id,
        provider: input.binding.provider,
        channelId: deliveryChannelId,
        conversationId: input.conversationId,
        body: input.body,
        format: "plain_text",
      });

      await this.deps.deliveryJobsRepository.markDelivered(deliveryJobId);

      const outbound = await this.deps.messagesRepository.createMessage({
        companyId: input.companyId,
        conversationId: input.conversationId,
        channelBindingId: input.binding.id,
        direction: "outbound",
        externalMessageId: delivery.externalMessageId,
        actorId: "assistant:system",
        actorName: "AI Assistant",
        body: input.body,
        rawPayload: {
          assistant: true,
        },
        correlationId: input.runId,
      });

      await this.deps.runsRepository.appendStep(input.runId, {
        companyId: input.companyId,
        stepType: "delivery",
        status: "ok",
        request: {
          provider: input.binding.provider,
          channelId: deliveryChannelId,
        },
        response: {
          messageId: outbound.id,
          externalMessageId: delivery.externalMessageId ?? null,
        },
      });

      return outbound.id;
    } catch (error) {
      const message = error instanceof Error ? error.message : "delivery failed";
      deliveryProviderFailTotal.inc({ provider: input.binding.provider });
      await this.deps.deliveryJobsRepository.markFailed(deliveryJobId, message);

      await this.deps.runsRepository.appendStep(input.runId, {
        companyId: input.companyId,
        stepType: "delivery",
        status: "error",
        request: {
          provider: input.binding.provider,
          channelId: deliveryChannelId,
        },
        error: message,
      });

      throw error;
    }
  }

  private buildMentionHandles(profileAssistantHandle?: string): Set<string> {
    const handles = new Set<string>();

    if (profileAssistantHandle && profileAssistantHandle.trim().length > 0) {
      handles.add(lower(profileAssistantHandle.trim()));
    }

    handles.add(lower(`@${env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME}`));
    handles.add(lower(env.ORCHESTRATOR_ASSISTANT_HANDLE));
    if (env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME.toLowerCase().endsWith("_bot")) {
      handles.add(lower(`@${env.ORCHESTRATOR_TELEGRAM_BOT_USERNAME.slice(0, -4)}`));
    }

    return handles;
  }

  private stripMentions(text: string, handles: Set<string>): string {
    let next = text.replace(/<@[^>\s]+>/g, " ");
    for (const handle of handles) {
      const pattern = new RegExp(escapeRegExp(handle), "ig");
      next = next.replace(pattern, " ");
    }

    return next.replace(/\s+/g, " ").trim();
  }

  private buildConversationTurns(
    messages: Array<Record<string, unknown>>,
    requestActorId: string,
  ): Array<{ role: "user" | "assistant"; text: string; ts?: string }> {
    const turns: Array<{ role: "user" | "assistant"; text: string; ts?: string }> = [];

    for (const message of messages) {
      const body = asString(message.body);
      const direction = asString(message.direction);
      const actorId = asString(message.actor_id);
      const createdAt = asString(message.created_at) ?? undefined;
      if (!body || !direction) {
        continue;
      }

      if (direction === "inbound" && actorId === requestActorId) {
        turns.push({
          role: "user",
          text: body.slice(0, 800),
          ts: createdAt,
        });
        continue;
      }

      if (direction === "outbound" && actorId === "assistant:system") {
        turns.push({
          role: "assistant",
          text: body.slice(0, 800),
          ts: createdAt,
        });
      }
    }

    return turns.slice(-10);
  }

  private isMentionEvent(event: IncomingEvent, handles: Set<string>): boolean {
    const mentions = event.message.mentions.map((entry) => lower(entry.value));
    if (mentions.some((mention) => handles.has(mention))) {
      return true;
    }

    const text = lower(event.message.text);
    for (const handle of handles) {
      if (text.includes(handle)) {
        return true;
      }
    }

    if (event.source === "slack") {
      return event.message.metadata?.slackEventType === "app_mention";
    }

    return false;
  }

  private composeShadowMessage(operations: AssistantResolvedOperation[], language: string): string {
    const summary = this.operationSummary(operations);
    if (language.startsWith("ru")) {
      return `Shadow mode: parsed command successfully. No changes were written. ${summary}`;
    }
    return `Shadow mode: parsed command successfully. No changes were written. ${summary}`;
  }

  private composeConfirmationPrompt(operations: AssistantResolvedOperation[], language: string): string {
    const summary = this.operationSummary(operations);
    if (language.startsWith("ru")) {
      return `${summary} Please confirm with yes or no.`;
    }
    return `${summary} Please confirm with yes or no.`;
  }

  private composeExecutionSuccessMessage(operations: AssistantResolvedOperation[], language: string): string {
    const summary = this.operationSummary(operations);
    if (language.startsWith("ru")) {
      return `Done. ${summary}`;
    }
    return `Done. ${summary}`;
  }

  private operationSummary(operations: AssistantResolvedOperation[]): string {
    let daysOffChanges = 0;
    let markerChanges = 0;

    for (const operation of operations) {
      switch (operation.type) {
        case "days_off_set_status":
        case "days_off_clear_status":
          daysOffChanges += operation.employeeIds.length * operation.dates.length;
          break;
        case "employee_set_birthday":
        case "employee_clear_birthday":
        case "employee_set_first_day":
        case "employee_clear_first_day":
          markerChanges += operation.employeeIds.length;
          break;
      }
    }

    return `Planned ${operations.length} operation(s): ${daysOffChanges} day-off updates, ${markerChanges} employee marker updates.`;
  }
}
