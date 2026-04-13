import { z } from "zod";

import { env } from "../config/env.js";
import { RunsRepository } from "../infra/repositories/runsRepository.js";
import { QueueService } from "../infra/queue.js";

export const botInvokeRequestSchema = z.object({
  companyId: z.string().uuid(),
  provider: z.enum(["webchat", "telegram", "slack", "teams"]),
  channelBindingId: z.string().uuid(),
  actorId: z.string().min(1),
  reason: z.string().min(1).max(500).default("manual invoke"),
});

export type BotInvokeRequest = z.infer<typeof botInvokeRequestSchema>;

export class BotInvokeService {
  constructor(private readonly runsRepository: RunsRepository, private readonly queueService: QueueService) {}

  async invoke(input: BotInvokeRequest, correlationId: string): Promise<{ runId: string }> {
    const run = await this.runsRepository.createRun({
      mode: "bot",
      triggerType: "manual_invoke",
      status: "queued",
      provider: input.provider,
      companyId: input.companyId,
      channelBindingId: input.channelBindingId,
      conversationId: null,
      correlationId,
      sourceEventId: null,
      inputMessageId: null,
    });

    await this.queueService.enqueueBotInvoke({
      companyId: input.companyId,
      runId: run.id,
      channelBindingId: input.channelBindingId,
      reason: input.reason,
      maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
    });

    return { runId: run.id };
  }
}

