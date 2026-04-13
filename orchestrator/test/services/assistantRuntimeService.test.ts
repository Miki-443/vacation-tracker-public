import { describe, expect, it, vi } from "vitest";

import { AssistantRuntimeService } from "../../src/services/assistantRuntimeService.js";
import type { AssistantResolvedOperation } from "../../src/contracts/assistant.js";
import type { IncomingEvent } from "../../src/contracts/events.js";

const COMPANY_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const RUN_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const CONVERSATION_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const CHANNEL_BINDING_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const EMPLOYEE_ID = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";

const baseEvent: IncomingEvent = {
  id: "telegram:1",
  source: "telegram",
  occurredAt: "2026-02-10T00:00:00.000Z",
  channel: {
    id: "tg-chat-1",
    type: "group",
    threadId: "tg-chat-1",
  },
  actor: {
    id: "telegram-user-1",
    displayName: "John",
  },
  message: {
    id: "10",
    text: "@assistant set vacation",
    mentions: [{ value: "@assistant", kind: "handle" }],
    metadata: {
      replyToBot: false,
    },
  },
  metadata: {},
};

const baseOperations: AssistantResolvedOperation[] = [
  {
    type: "employee_clear_birthday",
    employeeIds: [EMPLOYEE_ID],
    confidence: 1,
  },
];

const buildRuntime = (overrides?: {
  executionMode?: "shadow" | "write";
  provider?: "telegram" | "slack";
  canUseAllowed?: boolean;
  resolved?:
    | {
        kind: "execute";
        responseLanguage: string;
        operations: AssistantResolvedOperation[];
        requiresConfirmation: boolean;
        lowConfidence: boolean;
      }
    | {
        kind: "clarify" | "reject";
        responseLanguage: string;
        message: string;
      };
  pendingAction?: Record<string, unknown> | null;
  pendingActionByActor?: Record<string, unknown> | null;
  conversationMessages?: Array<Record<string, unknown>>;
  plannerOk?: boolean;
}) => {
  const runsRepository = {
    getRun: vi.fn(async () => ({
      id: RUN_ID,
      mode: "assistant",
      channel_binding_id: CHANNEL_BINDING_ID,
      conversation_id: CONVERSATION_ID,
    })),
    updateStatus: vi.fn(async () => undefined),
    appendStep: vi.fn(async () => undefined),
  };

  const botProfilesRepository = {
    getByCompany: vi.fn(async () => ({
      id: "profile-1",
      company_id: COMPANY_ID,
      channel_binding_id: CHANNEL_BINDING_ID,
      mode: "assistant",
      assistant_handle: "@assistant",
      bot_enabled: true,
      assistant_enabled: true,
      settings: {
        assistantTimezone: "UTC",
        assistantExecutionMode: overrides?.executionMode ?? "shadow",
        aiTokenLimit: 100000,
      },
    })),
  };

  const pendingActionsRepository = {
    findLatestPendingAssistantAction: vi.fn(async () => overrides?.pendingAction ?? null),
    findLatestPendingAssistantActionForActor: vi.fn(async () => overrides?.pendingActionByActor ?? null),
    createPendingAction: vi.fn(async () => ({
      id: "pending-1",
      confirmationToken: "token-1",
      expiresAt: "2026-02-10T10:00:00.000Z",
    })),
    setStatus: vi.fn(async () => undefined),
  };

  const channelBindingsRepository = {
    findById: vi.fn(async () => ({
      id: CHANNEL_BINDING_ID,
      company_id: COMPANY_ID,
      provider: overrides?.provider ?? "telegram",
      external_channel_id: "tg-chat-1",
      status: "active",
      metadata: {},
    })),
  };

  const messagesRepository = {
    createMessage: vi.fn(async () => ({ id: "outbound-message-1" })),
    listConversationMessages: vi.fn(async () => overrides?.conversationMessages ?? []),
  };

  const deliveryJobsRepository = {
    create: vi.fn(async () => "delivery-job-1"),
    markDelivered: vi.fn(async () => undefined),
    markFailed: vi.fn(async () => undefined),
  };

  const deliveryService = {
    deliver: vi.fn(async () => ({ externalMessageId: "external-1" })),
  };

  const toolAuditRepository = {
    insert: vi.fn(async () => undefined),
  };

  const plannerService = {
    plan: vi.fn(async () => {
      if (overrides?.plannerOk === false) {
        return {
          ok: false,
          language: "en",
          error: "planner failed",
        };
      }
      return {
        ok: true,
        language: "en",
        model: "openai/gpt-5-nano",
        usedFallback: false,
        promptTokens: 10,
        completionTokens: 5,
        plan: {
          intent: "execute",
          responseLanguage: "en",
          operations: [
            {
              type: "employee_clear_birthday",
              selector: {
                employeeNames: ["John"],
              },
              confidence: 1,
            },
          ],
        },
      };
    }),
  };

  const resolverService = {
    loadContext: vi.fn(async () => ({
      employees: [{ id: EMPLOYEE_ID, name: "John" }],
      statuses: [],
      tagTypes: [],
      tags: [],
      employeeTags: [],
    })),
    resolvePlan: vi.fn(
      () =>
        overrides?.resolved ?? {
          kind: "execute",
          responseLanguage: "en",
          operations: baseOperations,
          requiresConfirmation: false,
          lowConfidence: false,
        },
    ),
  };

  const sqlCompilerService = {
    compile: vi.fn(() => ["update employees set birthday = null"]),
  };

  const executionService = {
    execute: vi.fn(async () => ({ ok: true, result: { affected: 1 } })),
  };

  const quotaService = {
    canUse: vi.fn(async () => ({
      allowed: overrides?.canUseAllowed ?? true,
      usage: {
        monthBucket: "2026-02-01",
        promptTokens: 100,
        completionTokens: 100,
        totalTokens: 200,
      },
    })),
    registerUsage: vi.fn(async () => ({
      monthBucket: "2026-02-01",
      promptTokens: 110,
      completionTokens: 105,
      totalTokens: 215,
    })),
  };

  const service = new AssistantRuntimeService({
    runsRepository: runsRepository as never,
    botProfilesRepository: botProfilesRepository as never,
    pendingActionsRepository: pendingActionsRepository as never,
    channelBindingsRepository: channelBindingsRepository as never,
    messagesRepository: messagesRepository as never,
    deliveryJobsRepository: deliveryJobsRepository as never,
    deliveryService: deliveryService as never,
    toolAuditRepository: toolAuditRepository as never,
    plannerService: plannerService as never,
    resolverService: resolverService as never,
    sqlCompilerService: sqlCompilerService as never,
    executionService: executionService as never,
    quotaService: quotaService as never,
  });

  return {
    service,
    runsRepository,
    pendingActionsRepository,
    plannerService,
    resolverService,
    sqlCompilerService,
    executionService,
    quotaService,
    toolAuditRepository,
  };
};

describe("AssistantRuntimeService", () => {
  it("handles shadow mode without writes", async () => {
    const runtime = buildRuntime({
      executionMode: "shadow",
      resolved: {
        kind: "execute",
        responseLanguage: "en",
        operations: baseOperations,
        requiresConfirmation: false,
        lowConfidence: false,
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: baseEvent,
    });

    expect(runtime.executionService.execute).not.toHaveBeenCalled();
    expect(runtime.toolAuditRepository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        toolName: "assistant.plan_sql",
        success: true,
      }),
    );
    expect(runtime.runsRepository.updateStatus).toHaveBeenCalledWith(
      RUN_ID,
      "completed",
      expect.objectContaining({ finished: true }),
    );
  });

  it("passes recent conversation turns into planner context", async () => {
    const runtime = buildRuntime({
      executionMode: "shadow",
      conversationMessages: [
        {
          direction: "inbound",
          actor_id: "telegram-user-1",
          body: "Поставь сегодня праздничный всем сотрудникам из Франции",
          created_at: "2026-02-10T13:53:11.889369+00:00",
        },
        {
          direction: "outbound",
          actor_id: "assistant:system",
          body: "Уточните, пожалуйста, какой статус вы хотите установить?",
          created_at: "2026-02-10T13:53:41.884569+00:00",
        },
        {
          direction: "inbound",
          actor_id: "telegram-user-1",
          body: "holiday",
          created_at: "2026-02-10T13:54:12.16496+00:00",
        },
      ],
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        message: {
          ...baseEvent.message,
          text: "holiday",
        },
      },
    });

    expect(runtime.plannerService.plan).toHaveBeenCalledWith(
      expect.objectContaining({
        messageText: "holiday",
        conversationTurns: [
          {
            role: "user",
            text: "Поставь сегодня праздничный всем сотрудникам из Франции",
            ts: "2026-02-10T13:53:11.889369+00:00",
          },
          {
            role: "assistant",
            text: "Уточните, пожалуйста, какой статус вы хотите установить?",
            ts: "2026-02-10T13:53:41.884569+00:00",
          },
          {
            role: "user",
            text: "holiday",
            ts: "2026-02-10T13:54:12.16496+00:00",
          },
        ],
      }),
    );
  });

  it("creates pending assistant action when confirmation is required", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      resolved: {
        kind: "execute",
        responseLanguage: "en",
        operations: baseOperations,
        requiresConfirmation: true,
        lowConfidence: true,
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: baseEvent,
    });

    expect(runtime.pendingActionsRepository.createPendingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: "assistant_write",
        companyId: COMPANY_ID,
        runId: RUN_ID,
        conversationId: CONVERSATION_ID,
      }),
    );
    expect(runtime.executionService.execute).not.toHaveBeenCalled();
    expect(runtime.runsRepository.updateStatus).toHaveBeenCalledWith(
      RUN_ID,
      "awaiting_confirmation",
      expect.any(Object),
    );
  });

  it("executes pending command on yes confirmation", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      pendingAction: {
        id: "pending-yes-1",
        expires_at: "2099-02-10T10:00:00.000Z",
        action_payload: {
          companyId: COMPANY_ID,
          runId: RUN_ID,
          conversationId: CONVERSATION_ID,
          responseLanguage: "en",
          operations: baseOperations,
          sqlStatements: ["update employees set birthday = null"],
        },
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        message: {
          ...baseEvent.message,
          text: "@assistant yes",
        },
      },
    });

    expect(runtime.plannerService.plan).not.toHaveBeenCalled();
    expect(runtime.executionService.execute).toHaveBeenCalledWith(COMPANY_ID, baseOperations);
    expect(runtime.pendingActionsRepository.setStatus).toHaveBeenNthCalledWith(1, "pending-yes-1", "confirmed", "telegram-user-1");
    expect(runtime.pendingActionsRepository.setStatus).toHaveBeenNthCalledWith(2, "pending-yes-1", "executed");
    expect(runtime.toolAuditRepository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        toolName: "assistant.apply_operations",
        success: true,
      }),
    );
    expect(runtime.runsRepository.updateStatus).toHaveBeenCalledWith(
      RUN_ID,
      "completed",
      expect.objectContaining({ finished: true }),
    );
  });

  it("accepts yes confirmation in Telegram private chat without mention/reply", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      pendingAction: {
        id: "pending-private-yes-1",
        expires_at: "2099-02-10T10:00:00.000Z",
        action_payload: {
          companyId: COMPANY_ID,
          runId: RUN_ID,
          conversationId: CONVERSATION_ID,
          responseLanguage: "en",
          operations: baseOperations,
          sqlStatements: ["update employees set birthday = null"],
        },
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        message: {
          ...baseEvent.message,
          text: "yes",
          metadata: {
            chatType: "private",
            replyToBot: false,
          },
        },
      },
    });

    expect(runtime.executionService.execute).toHaveBeenCalledWith(COMPANY_ID, baseOperations);
  });

  it("falls back to actor-level pending lookup for Slack mention confirmations", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      provider: "slack",
      pendingAction: null,
      pendingActionByActor: {
        id: "pending-slack-yes-1",
        expires_at: "2099-02-10T10:00:00.000Z",
        action_payload: {
          companyId: COMPANY_ID,
          runId: RUN_ID,
          conversationId: CONVERSATION_ID,
          responseLanguage: "en",
          operations: baseOperations,
          sqlStatements: ["update employees set birthday = null"],
        },
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        source: "slack",
        message: {
          ...baseEvent.message,
          text: "<@U012345> yes",
          mentions: [{ value: "@assistant", kind: "direct_mention" }],
          metadata: {
            slackEventType: "app_mention",
          },
        },
      },
    });

    expect(runtime.pendingActionsRepository.findLatestPendingAssistantAction).toHaveBeenCalled();
    expect(runtime.pendingActionsRepository.findLatestPendingAssistantActionForActor).toHaveBeenCalledWith(
      COMPANY_ID,
      "telegram-user-1",
    );
    expect(runtime.plannerService.plan).not.toHaveBeenCalled();
    expect(runtime.executionService.execute).toHaveBeenCalledWith(COMPANY_ID, baseOperations);
  });

  it("accepts Slack thread yes confirmation without explicit mention", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      provider: "slack",
      pendingAction: {
        id: "pending-slack-thread-yes-1",
        expires_at: "2099-02-10T10:00:00.000Z",
        action_payload: {
          companyId: COMPANY_ID,
          runId: RUN_ID,
          conversationId: CONVERSATION_ID,
          responseLanguage: "en",
          operations: baseOperations,
          sqlStatements: ["update employees set birthday = null"],
        },
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        source: "slack",
        channel: {
          ...baseEvent.channel,
          threadId: "1770730555.000001",
        },
        message: {
          ...baseEvent.message,
          id: "1770730566.000002",
          text: "yes",
          mentions: [],
          metadata: {
            slackEventType: "message",
          },
        },
      },
    });

    expect(runtime.plannerService.plan).not.toHaveBeenCalled();
    expect(runtime.executionService.execute).toHaveBeenCalledWith(COMPANY_ID, baseOperations);
  });

  it("cancels pending command on no confirmation", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      pendingAction: {
        id: "pending-no-1",
        expires_at: "2099-02-10T10:00:00.000Z",
        action_payload: {
          companyId: COMPANY_ID,
          runId: RUN_ID,
          conversationId: CONVERSATION_ID,
          responseLanguage: "en",
          operations: baseOperations,
          sqlStatements: ["update employees set birthday = null"],
        },
      },
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: {
        ...baseEvent,
        message: {
          ...baseEvent.message,
          text: "@assistant no",
        },
      },
    });

    expect(runtime.plannerService.plan).not.toHaveBeenCalled();
    expect(runtime.executionService.execute).not.toHaveBeenCalled();
    expect(runtime.pendingActionsRepository.setStatus).toHaveBeenCalledWith("pending-no-1", "cancelled", "telegram-user-1");
    expect(runtime.runsRepository.updateStatus).toHaveBeenCalledWith(
      RUN_ID,
      "cancelled",
      expect.objectContaining({ finished: true }),
    );
  });

  it("fails closed when quota is exceeded", async () => {
    const runtime = buildRuntime({
      executionMode: "write",
      canUseAllowed: false,
    });

    await runtime.service.handleIngressEvent({
      runId: RUN_ID,
      companyId: COMPANY_ID,
      event: baseEvent,
    });

    expect(runtime.plannerService.plan).not.toHaveBeenCalled();
    expect(runtime.executionService.execute).not.toHaveBeenCalled();
    expect(runtime.runsRepository.updateStatus).toHaveBeenCalledWith(
      RUN_ID,
      "completed",
      expect.objectContaining({ finished: true }),
    );
  });
});
