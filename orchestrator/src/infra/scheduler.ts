import { randomUUID } from "node:crypto";

import { env } from "../config/env.js";
import { DistributedLock } from "./lock.js";
import { QueueService } from "./queue.js";

const SCHEDULER_LOCK_KEY = "orchestrator:scheduler:lock";

export class Scheduler {
  private interval: NodeJS.Timeout | null = null;
  private readonly lockOwner = randomUUID();

  constructor(private readonly queueService: QueueService, private readonly lock: DistributedLock) {}

  start(onTickMetrics?: (moved: number, driftMs: number) => void, onBeforeMove?: () => Promise<void>) {
    if (this.interval) {
      return;
    }

    this.interval = setInterval(async () => {
      const lockAcquired = await this.lock.tryAcquire(
        SCHEDULER_LOCK_KEY,
        Math.max(30_000, env.ORCHESTRATOR_SCHEDULER_TICK_MS * 3),
        this.lockOwner,
      );
      if (!lockAcquired) {
        return;
      }

      const tickStartedAt = Date.now();
      try {
        if (onBeforeMove) {
          await onBeforeMove();
        }
        const moved = await this.queueService.moveDueJobs(env.ORCHESTRATOR_SCHEDULER_BATCH_SIZE);
        const driftMs = Date.now() - tickStartedAt;
        if (onTickMetrics) {
          onTickMetrics(moved, driftMs);
        }
      } finally {
        await this.lock.release(SCHEDULER_LOCK_KEY, this.lockOwner);
      }
    }, env.ORCHESTRATOR_SCHEDULER_TICK_MS);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }
}
