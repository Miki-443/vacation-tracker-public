import { z } from "zod";

import { env } from "../config/env.js";
import { PendingActionsRepository } from "../infra/repositories/pendingActionsRepository.js";
import { QueueService } from "../infra/queue.js";

export const actionCommandSchema = z.object({
  actorId: z.string().min(1),
});

export type ActionCommand = z.infer<typeof actionCommandSchema>;

export class ActionService {
  constructor(private readonly pendingActionsRepository: PendingActionsRepository, private readonly queueService: QueueService) {}

  async confirm(pendingActionId: string, input: ActionCommand): Promise<{ accepted: boolean; status: string }> {
    const pending = await this.pendingActionsRepository.getById(pendingActionId);
    if (!pending) {
      return { accepted: false, status: "not_found" };
    }
    if (pending.status !== "pending") {
      return { accepted: false, status: String(pending.status) };
    }

    await this.pendingActionsRepository.setStatus(pendingActionId, "confirmed", input.actorId);
    await this.queueService.enqueueAction("action_confirm", {
      pendingActionId,
      actorId: input.actorId,
      companyId: String(pending.company_id),
      runId: pending.run_id ? String(pending.run_id) : undefined,
      maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
    });
    return { accepted: true, status: "confirmed" };
  }

  async cancel(pendingActionId: string, input: ActionCommand): Promise<{ accepted: boolean; status: string }> {
    const pending = await this.pendingActionsRepository.getById(pendingActionId);
    if (!pending) {
      return { accepted: false, status: "not_found" };
    }
    if (pending.status !== "pending") {
      return { accepted: false, status: String(pending.status) };
    }

    await this.pendingActionsRepository.setStatus(pendingActionId, "cancelled", input.actorId);
    await this.queueService.enqueueAction("action_cancel", {
      pendingActionId,
      actorId: input.actorId,
      companyId: String(pending.company_id),
      runId: pending.run_id ? String(pending.run_id) : undefined,
      maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
    });
    return { accepted: true, status: "cancelled" };
  }
}

