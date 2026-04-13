import { describe, expect, it, vi } from "vitest";

import { IngressService } from "../../src/services/ingressService.js";
import type { IncomingEvent } from "../../src/contracts/events.js";

const buildDeps = () => {
  const channelBindingsRepository = {
    findActiveByProviderChannel: vi.fn(async () => ({
      id: "binding-1",
      company_id: "company-1",
      provider: "telegram",
      external_channel_id: "channel-1",
      status: "active",
    })),
    findActiveSlackByTeamId: vi.fn(async () => null),
  };

  const conversationsRepository = {
    ensureConversation: vi.fn(async () => ({ id: "conversation-1" })),
  };

  const messagesRepository = {
    createMessage: vi.fn(async () => ({ id: "message-1" })),
  };

  const runsRepository = {
    createRun: vi.fn(async () => ({ id: "run-1" })),
  };

  const idempotencyRepository = {
    reserve: vi.fn(async () => "accepted"),
  };

  const queueService = {
    enqueueIngressEvent: vi.fn(async () => undefined),
  };

  const service = new IngressService(
    channelBindingsRepository as never,
    conversationsRepository as never,
    messagesRepository as never,
    runsRepository as never,
    idempotencyRepository as never,
    queueService as never,
  );

  return {
    service,
    runsRepository,
  };
};

const baseEvent: IncomingEvent = {
  id: "evt-1",
  source: "telegram",
  occurredAt: "2026-02-10T00:00:00.000Z",
  channel: {
    id: "channel-1",
    type: "channel",
    threadId: "thread-1",
  },
  actor: {
    id: "actor-1",
    displayName: "Actor",
  },
  message: {
    id: "message-1",
    text: "hello",
    mentions: [],
    metadata: {},
  },
  metadata: {},
};

describe("IngressService assistant mention mode", () => {
  it("uses assistant mode for Slack app_mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "slack",
        message: {
          ...baseEvent.message,
          metadata: {
            slackEventType: "app_mention",
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("uses bot mode for Slack non-mention messages", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "slack",
        channel: {
          ...baseEvent.channel,
          threadId: "message-1",
        },
        message: {
          ...baseEvent.message,
          metadata: {
            slackEventType: "message",
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "bot",
        triggerType: "manual_invoke",
      }),
    );
  });

  it("uses assistant mode for Slack thread replies without explicit mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "slack",
        channel: {
          ...baseEvent.channel,
          threadId: "thread-abc",
        },
        message: {
          ...baseEvent.message,
          id: "message-2",
          text: "yes",
          metadata: {
            slackEventType: "message",
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("uses assistant mode for Slack text mentions with known handle", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "slack",
        message: {
          ...baseEvent.message,
          text: "@minimal_timeoff please set vacation",
          metadata: {
            slackEventType: "message",
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("falls back to workspace Slack binding by teamId when channel binding is missing", async () => {
    const { runsRepository } = buildDeps();
    const dedicatedChannelBindingsRepository = {
      findActiveByProviderChannel: vi.fn(async () => null),
      findActiveSlackByTeamId: vi.fn(async () => ({
        id: "binding-slack",
        company_id: "company-1",
        provider: "slack",
        external_channel_id: "COLDCHANNEL",
        status: "active",
      })),
    };
    const dedicatedService = new IngressService(
      dedicatedChannelBindingsRepository as never,
      {
        ensureConversation: vi.fn(async () => ({ id: "conversation-1" })),
      } as never,
      {
        createMessage: vi.fn(async () => ({ id: "message-1" })),
      } as never,
      runsRepository as never,
      {
        reserve: vi.fn(async () => "accepted"),
      } as never,
      {
        enqueueIngressEvent: vi.fn(async () => undefined),
      } as never,
    );

    await dedicatedService.handleEvent({
      event: {
        ...baseEvent,
        source: "slack",
        channel: {
          ...baseEvent.channel,
          id: "CNEWCHANNEL",
        },
        message: {
          ...baseEvent.message,
          metadata: {
            slackEventType: "app_mention",
          },
        },
        metadata: {
          teamId: "T0AE04LR71S",
        },
      },
      correlationId: "corr-1",
    });

    expect(dedicatedChannelBindingsRepository.findActiveSlackByTeamId).toHaveBeenCalledWith("T0AE04LR71S");
    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: "company-1",
        channelBindingId: "binding-slack",
      }),
    );
  });

  it("uses assistant mode for Telegram mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "telegram",
        message: {
          ...baseEvent.message,
          text: "@minimal_timeoff_bot set vacation",
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("uses assistant mode for Telegram private chat without explicit mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "telegram",
        message: {
          ...baseEvent.message,
          text: "set vacation for John",
          metadata: {
            chatType: "private",
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("uses assistant mode for Telegram group replies to bot without explicit mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "telegram",
        message: {
          ...baseEvent.message,
          text: "set vacation for John",
          metadata: {
            chatType: "group",
            replyToBot: true,
          },
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "assistant",
        triggerType: "mention",
      }),
    );
  });

  it("uses bot mode for Telegram non-mention", async () => {
    const { service, runsRepository } = buildDeps();

    await service.handleEvent({
      event: {
        ...baseEvent,
        source: "telegram",
        message: {
          ...baseEvent.message,
          text: "set vacation",
        },
      },
      correlationId: "corr-1",
    });

    expect(runsRepository.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "bot",
        triggerType: "manual_invoke",
      }),
    );
  });
});
