import { env } from "../config/env.js";
import { randomUUID } from "node:crypto";
import { scheduleMaterializationLatencyMs, scheduleMissTotal } from "../telemetry/metrics.js";
import { BotSchedulesRepository } from "../infra/repositories/botSchedulesRepository.js";
import { ChannelBindingsRepository } from "../infra/repositories/channelBindingsRepository.js";
import { QueueService } from "../infra/queue.js";
import { RunsRepository } from "../infra/repositories/runsRepository.js";
import { computeNextRunAt } from "./scheduleTime.js";

export class ScheduleMaterializerService {
  constructor(
    private readonly botSchedulesRepository: BotSchedulesRepository,
    private readonly channelBindingsRepository: ChannelBindingsRepository,
    private readonly runsRepository: RunsRepository,
    private readonly queueService: QueueService,
  ) {}

  async materializeDueSchedules(): Promise<number> {
    const startedAt = Date.now();
    const nowIso = new Date().toISOString();
    const dueSchedules = await this.botSchedulesRepository.listDue(nowIso, env.ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH);

    let created = 0;
    for (const schedule of dueSchedules) {
      if (!schedule.next_run_at) {
        continue;
      }
      const lateMs = Date.now() - new Date(schedule.next_run_at).getTime();
      if (lateMs > 30_000) {
        scheduleMissTotal.inc();
      }

      let binding = await this.channelBindingsRepository.findById(schedule.channel_binding_id);
      if (!binding || binding.status !== "active") {
        const nextRunAt = computeNextRunAt(schedule.cron_expr, schedule.timezone, new Date());
        await this.botSchedulesRepository.markMaterialized(schedule.id, nowIso, nextRunAt);
        continue;
      }
      if (binding.provider === "telegram" && binding.metadata?.chatType === "private") {
        const telegramBindings = await this.channelBindingsRepository.listByCompanyProvider(schedule.company_id, "telegram");
        const activeGroup = telegramBindings.find(
          (entry) => entry.status === "active" && entry.metadata?.chatType !== "private",
        );
        if (activeGroup) {
          binding = activeGroup;
        }
      }
      if (binding.provider === "webchat") {
        const nextRunAt = computeNextRunAt(schedule.cron_expr, schedule.timezone, new Date());
        await this.botSchedulesRepository.markMaterialized(schedule.id, nowIso, nextRunAt);
        continue;
      }

      const run = await this.runsRepository.createRun({
        mode: "bot",
        triggerType: "schedule",
        status: "queued",
        provider: binding.provider,
        companyId: schedule.company_id,
        channelBindingId: binding.id,
        conversationId: null,
        correlationId: randomUUID(),
        sourceEventId: null,
        inputMessageId: null,
      });

      await this.queueService.enqueueScheduledRun({
        companyId: schedule.company_id,
        runId: run.id,
        channelBindingId: binding.id,
        provider: binding.provider,
        scheduleId: schedule.id,
        template: String((schedule.payload?.template as string | undefined) ?? "daily_summary"),
        scheduleName: schedule.name,
        timezone: schedule.timezone,
        notifications:
          (schedule.payload?.notifications as Record<string, unknown> | undefined) ?? undefined,
        maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
      });

      const nextRunAt = computeNextRunAt(schedule.cron_expr, schedule.timezone, new Date());
      await this.botSchedulesRepository.markMaterialized(schedule.id, nowIso, nextRunAt);
      created += 1;
    }

    scheduleMaterializationLatencyMs.observe(Date.now() - startedAt);
    return created;
  }
}
