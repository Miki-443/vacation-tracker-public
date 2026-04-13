import { randomUUID } from "node:crypto";

import { env } from "../config/env.js";
import { logger } from "../telemetry/logger.js";
import { deliveryProviderFailTotal, runLatencyMs } from "../telemetry/metrics.js";
import { DeliveryService } from "../services/deliveryService.js";
import { ToolExecutorService } from "../services/toolExecutorService.js";
import { BotTemplateService } from "../services/botTemplateService.js";
import { AssistantRuntimeService } from "../services/assistantRuntimeService.js";
import { QueueService, type QueueJob } from "./queue.js";
import { ChannelBindingsRepository } from "./repositories/channelBindingsRepository.js";
import { ConversationsRepository } from "./repositories/conversationsRepository.js";
import { DeliveryJobsRepository } from "./repositories/deliveryJobsRepository.js";
import { MessagesRepository } from "./repositories/messagesRepository.js";
import { PendingActionsRepository } from "./repositories/pendingActionsRepository.js";
import { RunsRepository } from "./repositories/runsRepository.js";
import { ToolAuditRepository } from "./repositories/toolAuditRepository.js";
import type { ScheduleTemplate } from "../contracts/control.js";

type JobHandlerDependencies = {
  runsRepository: RunsRepository;
  pendingActionsRepository: PendingActionsRepository;
  channelBindingsRepository: ChannelBindingsRepository;
  conversationsRepository: ConversationsRepository;
  messagesRepository: MessagesRepository;
  deliveryJobsRepository: DeliveryJobsRepository;
  deliveryService: DeliveryService;
  toolExecutorService: ToolExecutorService;
  toolAuditRepository: ToolAuditRepository;
  botTemplateService: BotTemplateService;
  assistantRuntimeService: AssistantRuntimeService;
};

type NotificationFlags = {
  daysOff?: boolean;
  birthdays?: boolean;
  anniversary?: boolean;
};

const retryDelayMs = (attempt: number) => Math.min(30_000, 1000 * 2 ** attempt);

export class Worker {
  private active = false;
  private readonly loops: Promise<void>[] = [];

  constructor(private readonly queueService: QueueService, private readonly deps: JobHandlerDependencies) {}

  start() {
    if (this.active) {
      return;
    }
    this.active = true;
    for (let index = 0; index < env.ORCHESTRATOR_WORKER_CONCURRENCY; index += 1) {
      this.loops.push(this.workLoop(index));
    }
  }

  async stop(): Promise<void> {
    this.active = false;
    await Promise.allSettled(this.loops);
  }

  private async workLoop(slot: number): Promise<void> {
    while (this.active) {
      const job = await this.queueService.reserveNext(1);
      if (!job) {
        continue;
      }

      try {
        await this.handleJob(job);
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown worker failure";
        logger.error({ slot, jobType: job.type, jobId: job.id, error: message }, "worker job failed");
        if (job.attempts + 1 > job.maxRetries) {
          await this.queueService.deadLetter(job, message);
          if (job.runId) {
            await this.deps.runsRepository.updateStatus(job.runId, "failed", {
              errorCode: "JOB_RETRIES_EXHAUSTED",
              errorMessage: message,
              finished: true,
            });
          }
        } else {
          await this.queueService.retry(job, retryDelayMs(job.attempts));
        }
      }
    }
  }

  private async handleJob(job: QueueJob): Promise<void> {
    const startedAt = Date.now();
    switch (job.type) {
      case "ingress_event":
        await this.handleIngressEvent(job);
        break;
      case "bot_invoke":
        await this.handleBotInvoke(job);
        break;
      case "action_confirm":
        await this.handleActionConfirm(job);
        break;
      case "action_cancel":
        await this.handleActionCancel(job);
        break;
      case "scheduled_run":
        await this.handleScheduledRun(job);
        break;
      default:
        throw new Error(`Unsupported job type: ${job.type satisfies never}`);
    }
    if (job.runId) {
      runLatencyMs.observe(Date.now() - startedAt);
    }
  }

  private async handleIngressEvent(job: QueueJob): Promise<void> {
    if (!job.runId || !job.companyId) {
      throw new Error("ingress_event job requires runId and companyId");
    }

    const run = await this.deps.runsRepository.getRun(job.runId);
    const mode = typeof run?.mode === "string" ? run.mode : null;

    if (mode === "assistant") {
      const event = (job.payload.event as Record<string, unknown> | undefined) ?? null;
      if (!event) {
        throw new Error("ingress_event payload is missing event for assistant mode.");
      }
      await this.deps.assistantRuntimeService.handleIngressEvent({
        runId: job.runId,
        companyId: job.companyId,
        event,
      });
      return;
    }

    await this.deps.runsRepository.updateStatus(job.runId, "running");
    await this.deps.runsRepository.appendStep(job.runId, {
      companyId: job.companyId,
      stepType: "router",
      status: "ok",
      request: job.payload,
      response: {
        message: "BOT ingress accepted. BOT business logic remains on existing flow.",
      },
    });
    await this.deps.runsRepository.updateStatus(job.runId, "completed", { finished: true });
  }

  private async handleBotInvoke(job: QueueJob): Promise<void> {
    await this.executeBotOutput(job, "daily_summary", "manual invoke", undefined, undefined);
  }

  private async handleScheduledRun(job: QueueJob): Promise<void> {
    const template = String(job.payload.template ?? "daily_summary") as ScheduleTemplate;
    const scheduleName = String(job.payload.scheduleName ?? "scheduled");
    const timezone = typeof job.payload.timezone === "string" ? job.payload.timezone : undefined;
    const notifications = (job.payload.notifications as NotificationFlags | null | undefined) ?? undefined;
    await this.executeBotOutput(job, template, scheduleName, timezone, notifications);
  }

  private async executeBotOutput(
    job: QueueJob,
    template: ScheduleTemplate,
    scheduleName: string,
    timezone?: string,
    notifications?: NotificationFlags,
  ): Promise<void> {
    if (!job.runId || !job.companyId || !job.channelBindingId) {
      throw new Error("bot output job requires runId, companyId, and channelBindingId");
    }

    await this.deps.runsRepository.updateStatus(job.runId, "running");
    const binding = await this.deps.channelBindingsRepository.findById(job.channelBindingId);
    if (!binding || binding.company_id !== job.companyId) {
      throw new Error("Channel binding not found for bot run.");
    }

    const conversation = await this.deps.conversationsRepository.ensureConversation({
      companyId: job.companyId,
      channelBindingId: binding.id,
      externalThreadId: binding.external_channel_id,
    });

    const body = await this.deps.botTemplateService.buildMessage({
      companyId: job.companyId,
      template,
      scheduleName,
      timezone,
      notifications,
    });

    const deliveryJobId = await this.deps.deliveryJobsRepository.create({
      companyId: job.companyId,
      runId: job.runId,
      channelBindingId: binding.id,
      provider: binding.provider,
      idempotencyKey: `${job.runId}:${binding.provider}:${binding.external_channel_id}`,
      payload: {
        template,
        scheduleName,
        timezone: timezone ?? null,
        notifications: notifications ?? null,
      },
    });

    try {
      const deliveryResult = await this.deps.deliveryService.deliver({
        id: randomUUID(),
        companyId: job.companyId,
        channelBindingId: binding.id,
        provider: binding.provider,
        channelId: binding.external_channel_id,
        conversationId: conversation.id,
        body,
        format: "plain_text",
      });

      await this.deps.deliveryJobsRepository.markDelivered(deliveryJobId);
      const outboundMessage = await this.deps.messagesRepository.createMessage({
        companyId: job.companyId,
        conversationId: conversation.id,
        channelBindingId: binding.id,
        direction: "outbound",
        externalMessageId: deliveryResult.externalMessageId,
        actorId: "bot:system",
        actorName: "BOT",
        body,
        rawPayload: {
          template,
          scheduleName,
          timezone: timezone ?? null,
          notifications: notifications ?? null,
        },
        correlationId: job.runId,
      });

      await this.deps.toolAuditRepository.insert({
        companyId: job.companyId,
        runId: job.runId,
        toolName: "bot.template_output",
        action: "write",
        actorId: "bot:system",
        targetTable: "messages",
        requestPayload: {
          template,
          scheduleName,
          timezone: timezone ?? null,
          notifications: notifications ?? null,
        },
        responsePayload: {
          messageId: outboundMessage.id,
          externalMessageId: deliveryResult.externalMessageId ?? null,
        },
        success: true,
      });

      await this.deps.runsRepository.appendStep(job.runId, {
        companyId: job.companyId,
        stepType: "delivery",
        status: "ok",
        request: {
          template,
          scheduleName,
          timezone: timezone ?? null,
          notifications: notifications ?? null,
          provider: binding.provider,
          channelId: binding.external_channel_id,
        },
        response: {
          messageId: outboundMessage.id,
          externalMessageId: deliveryResult.externalMessageId ?? null,
        },
      });

      await this.deps.runsRepository.updateStatus(job.runId, "completed", {
        outputMessageId: outboundMessage.id,
        finished: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "delivery failed";
      deliveryProviderFailTotal.inc({ provider: binding.provider });
      await this.deps.deliveryJobsRepository.markFailed(deliveryJobId, message);
      await this.deps.toolAuditRepository.insert({
        companyId: job.companyId,
        runId: job.runId,
        toolName: "bot.template_output",
        action: "write",
        actorId: "bot:system",
        targetTable: "messages",
        requestPayload: {
          template,
          scheduleName,
          timezone: timezone ?? null,
          notifications: notifications ?? null,
        },
        success: false,
        errorMessage: message,
      });
      throw error;
    }
  }

  private async handleActionConfirm(job: QueueJob): Promise<void> {
    const pendingActionId = String(job.payload.pendingActionId ?? "");
    const actorId = String(job.payload.actorId ?? "");
    if (!pendingActionId || !actorId) {
      throw new Error("action_confirm job requires pendingActionId and actorId");
    }
    const result = await this.deps.toolExecutorService.deleteDataConfirm({
      pendingActionId,
      actorId,
    });
    if (!result.ok) {
      throw new Error(result.error ?? "delete confirmation failed");
    }
    if (job.runId && job.companyId) {
      await this.deps.runsRepository.appendStep(job.runId, {
        companyId: job.companyId,
        stepType: "tool_call",
        toolName: "assistant.delete_data_confirm",
        status: "ok",
        request: job.payload,
        response: result.data,
      });
      await this.deps.runsRepository.updateStatus(job.runId, "completed", { finished: true });
    }
  }

  private async handleActionCancel(job: QueueJob): Promise<void> {
    const pendingActionId = String(job.payload.pendingActionId ?? "");
    if (!pendingActionId) {
      throw new Error("action_cancel job requires pendingActionId");
    }
    await this.deps.pendingActionsRepository.setStatus(pendingActionId, "cancelled");
    if (job.runId && job.companyId) {
      await this.deps.runsRepository.appendStep(job.runId, {
        companyId: job.companyId,
        stepType: "system",
        status: "ok",
        request: job.payload,
        response: {
          message: "Pending delete action cancelled.",
        },
      });
      await this.deps.runsRepository.updateStatus(job.runId, "cancelled", { finished: true });
    }
  }
}
