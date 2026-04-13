import { describe, expect, it, vi } from "vitest";

import { ActionService } from "../../src/services/actionService.js";

describe("ActionService", () => {
  it("confirms pending action and enqueues confirmation job", async () => {
    const pendingActionsRepository = {
      getById: vi.fn(async () => ({
        status: "pending",
        company_id: "company-1",
        run_id: "run-1",
      })),
      setStatus: vi.fn(async () => undefined),
    };

    const queueService = {
      enqueueAction: vi.fn(async () => undefined),
    };

    const service = new ActionService(pendingActionsRepository as never, queueService as never);
    const result = await service.confirm("pending-1", { actorId: "actor-1" });

    expect(result).toEqual({ accepted: true, status: "confirmed" });
    expect(pendingActionsRepository.setStatus).toHaveBeenCalledWith("pending-1", "confirmed", "actor-1");
    expect(queueService.enqueueAction).toHaveBeenCalledWith(
      "action_confirm",
      expect.objectContaining({
        pendingActionId: "pending-1",
        actorId: "actor-1",
        companyId: "company-1",
        runId: "run-1",
      }),
    );
  });

  it("cancels pending action and enqueues cancellation job", async () => {
    const pendingActionsRepository = {
      getById: vi.fn(async () => ({
        status: "pending",
        company_id: "company-1",
        run_id: null,
      })),
      setStatus: vi.fn(async () => undefined),
    };

    const queueService = {
      enqueueAction: vi.fn(async () => undefined),
    };

    const service = new ActionService(pendingActionsRepository as never, queueService as never);
    const result = await service.cancel("pending-2", { actorId: "actor-2" });

    expect(result).toEqual({ accepted: true, status: "cancelled" });
    expect(pendingActionsRepository.setStatus).toHaveBeenCalledWith("pending-2", "cancelled", "actor-2");
    expect(queueService.enqueueAction).toHaveBeenCalledWith(
      "action_cancel",
      expect.objectContaining({
        pendingActionId: "pending-2",
        actorId: "actor-2",
        companyId: "company-1",
      }),
    );
  });

  it("returns not_found when pending action does not exist", async () => {
    const pendingActionsRepository = {
      getById: vi.fn(async () => null),
      setStatus: vi.fn(),
    };

    const queueService = {
      enqueueAction: vi.fn(),
    };

    const service = new ActionService(pendingActionsRepository as never, queueService as never);
    const result = await service.confirm("missing", { actorId: "actor-1" });

    expect(result).toEqual({ accepted: false, status: "not_found" });
    expect(pendingActionsRepository.setStatus).not.toHaveBeenCalled();
    expect(queueService.enqueueAction).not.toHaveBeenCalled();
  });
});

