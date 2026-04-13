import { randomUUID } from "node:crypto";

import type { Redis } from "ioredis";

import type { ChannelProvider, IncomingEvent } from "../contracts/events.js";

export type QueueJobType =
  | "ingress_event"
  | "bot_invoke"
  | "action_confirm"
  | "action_cancel"
  | "scheduled_run";

export type QueueJob = {
  id: string;
  type: QueueJobType;
  companyId?: string;
  runId?: string;
  channelBindingId?: string;
  provider?: ChannelProvider;
  payload: Record<string, unknown>;
  attempts: number;
  maxRetries: number;
  createdAt: string;
};

const QUEUE_READY_KEY = "orchestrator:jobs:ready";
const QUEUE_DUE_KEY = "orchestrator:jobs:due";
const QUEUE_DEAD_KEY = "orchestrator:jobs:dead_letter";

const encode = (job: QueueJob) => JSON.stringify(job);
const decode = (raw: string): QueueJob => JSON.parse(raw) as QueueJob;

const createBaseJob = (
  type: QueueJobType,
  payload: Record<string, unknown>,
  maxRetries: number,
  runId?: string,
  companyId?: string,
  channelBindingId?: string,
  provider?: ChannelProvider,
): QueueJob => ({
  id: randomUUID(),
  type,
  payload,
  runId,
  companyId,
  channelBindingId,
  provider,
  attempts: 0,
  maxRetries,
  createdAt: new Date().toISOString(),
});

export class QueueService {
  constructor(private readonly redis: Redis) {}

  async enqueueNow(job: QueueJob): Promise<void> {
    await this.redis.lpush(QUEUE_READY_KEY, encode(job));
  }

  async enqueueIn(job: QueueJob, delayMs: number): Promise<void> {
    const dueScore = Date.now() + Math.max(0, delayMs);
    await this.redis.zadd(QUEUE_DUE_KEY, dueScore, encode(job));
  }

  async enqueueIngressEvent(
    event: IncomingEvent,
    options: { maxRetries: number; runId: string; companyId: string },
  ): Promise<QueueJob> {
    const job = createBaseJob(
      "ingress_event",
      { event },
      options.maxRetries,
      options.runId,
      options.companyId,
      undefined,
      event.source,
    );
    await this.enqueueNow(job);
    return job;
  }

  async enqueueBotInvoke(payload: {
    companyId: string;
    runId: string;
    channelBindingId: string;
    reason: string;
    maxRetries: number;
  }): Promise<QueueJob> {
    const job = createBaseJob(
      "bot_invoke",
      {
        channelBindingId: payload.channelBindingId,
        reason: payload.reason,
      },
      payload.maxRetries,
      payload.runId,
      payload.companyId,
      payload.channelBindingId,
    );
    await this.enqueueNow(job);
    return job;
  }

  async enqueueScheduledRun(payload: {
    companyId: string;
    runId: string;
    channelBindingId: string;
    provider: ChannelProvider;
    scheduleId: string;
    scheduleName: string;
    template: string;
    timezone?: string;
    notifications?: Record<string, unknown>;
    maxRetries: number;
  }): Promise<QueueJob> {
    const job = createBaseJob(
      "scheduled_run",
      {
        scheduleId: payload.scheduleId,
        scheduleName: payload.scheduleName,
        template: payload.template,
        timezone: payload.timezone,
        notifications: payload.notifications ?? null,
      },
      payload.maxRetries,
      payload.runId,
      payload.companyId,
      payload.channelBindingId,
      payload.provider,
    );
    await this.enqueueNow(job);
    return job;
  }

  async enqueueAction(
    type: "action_confirm" | "action_cancel",
    payload: { pendingActionId: string; actorId: string; companyId: string; runId?: string; maxRetries: number },
  ): Promise<QueueJob> {
    const job = createBaseJob(
      type,
      { pendingActionId: payload.pendingActionId, actorId: payload.actorId },
      payload.maxRetries,
      payload.runId,
      payload.companyId,
      undefined,
    );
    await this.enqueueNow(job);
    return job;
  }

  async moveDueJobs(batchSize: number): Promise<number> {
    const now = Date.now();
    const rawJobs = await this.redis.zrangebyscore(QUEUE_DUE_KEY, 0, now, "LIMIT", 0, batchSize);
    if (rawJobs.length === 0) {
      return 0;
    }

    const pipeline = this.redis.pipeline();
    rawJobs.forEach((entry) => {
      pipeline.zrem(QUEUE_DUE_KEY, entry);
      pipeline.lpush(QUEUE_READY_KEY, entry);
    });
    await pipeline.exec();
    return rawJobs.length;
  }

  async reserveNext(timeoutSeconds = 1): Promise<QueueJob | null> {
    const result = await this.redis.brpop(QUEUE_READY_KEY, timeoutSeconds);
    if (!result || result.length < 2) {
      return null;
    }

    return decode(result[1]);
  }

  async retry(job: QueueJob, delayMs: number): Promise<void> {
    const next: QueueJob = {
      ...job,
      attempts: job.attempts + 1,
    };
    await this.enqueueIn(next, delayMs);
  }

  async deadLetter(job: QueueJob, errorMessage: string): Promise<void> {
    const payload = {
      ...job,
      failedAt: new Date().toISOString(),
      errorMessage,
    };
    await this.redis.lpush(QUEUE_DEAD_KEY, JSON.stringify(payload));
  }

  async getQueueLagMs(): Promise<number> {
    const newest = await this.redis.lindex(QUEUE_READY_KEY, 0);
    if (!newest) {
      return 0;
    }
    const parsed = decode(newest);
    return Math.max(0, Date.now() - new Date(parsed.createdAt).getTime());
  }
}
