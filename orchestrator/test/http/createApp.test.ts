import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

type AuthUserResponse = {
  data: {
    user: {
      id: string;
      email: string | null;
    } | null;
  };
  error: Error | null;
};

const getUserMock = vi.fn<(...args: unknown[]) => Promise<AuthUserResponse>>();

vi.mock("../../src/infra/supabaseAdmin.js", () => ({
  supabaseAdmin: {
    auth: {
      getUser: getUserMock,
    },
  },
}));

const buildDeps = () => {
  const ingressService = {
    handleEvent: vi.fn(async () => ({ accepted: true })),
  };

  const botInvokeService = {
    invoke: vi.fn(async () => ({ runId: "run-1", status: "queued" })),
  };

  const actionService = {
    confirm: vi.fn(async () => ({ accepted: true })),
    cancel: vi.fn(async () => ({ accepted: true })),
  };

  const runsRepository = {
    getRun: vi.fn(async () => null),
  };

  const mcpService = {
    handle: vi.fn(async () => ({ jsonrpc: "2.0", result: { ok: true } })),
  };

  const controlPlaneService = {
    resolveAccess: vi.fn(async () => ({ canWrite: true, role: "admin" })),
    getProfile: vi.fn(async () => ({ role: "admin", canWrite: true })),
  };

  const slackEventsService = {
    verifySignature: vi.fn(() => false),
    handlePayload: vi.fn(async () => ({ kind: "accepted", accepted: true })),
  };

  const telegramOnboardingService = {
    handleUpdate: vi.fn(async () => ({ accepted: true })),
  };

  return {
    ingressService,
    botInvokeService,
    actionService,
    runsRepository,
    mcpService,
    controlPlaneService,
    slackEventsService,
    telegramOnboardingService,
  };
};

describe("createApp", () => {
  const companyId = "11111111-1111-1111-1111-111111111111";
  const channelBindingId = "22222222-2222-2222-2222-222222222222";

  beforeEach(() => {
    getUserMock.mockReset();
  });

  it("returns health endpoint payload", async () => {
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(buildDeps() as never);

    const response = await request(app).get("/healthz");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      service: "vacation-tracker-orchestrator",
    });
  });

  it("returns CORS headers for trusted origins on preflight requests", async () => {
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(buildDeps() as never);

    const response = await request(app)
      .options("/v1/control/profile")
      .set("origin", "http://localhost:3000");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(response.headers["access-control-allow-methods"]).toContain("GET");
  });

  it("requires bearer token for control routes", async () => {
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(buildDeps() as never);

    const response = await request(app).get("/v1/control/profile").query({ companyId });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Missing bearer token/i);
  });

  it("rejects invalid bearer token", async () => {
    getUserMock.mockResolvedValue({
      data: { user: null },
      error: new Error("invalid"),
    });

    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(buildDeps() as never);

    const response = await request(app)
      .get("/v1/control/profile")
      .set("authorization", "Bearer invalid")
      .query({ companyId });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Invalid auth token/i);
  });

  it("passes authenticated profile request to control plane service", async () => {
    getUserMock.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          email: "user@example.com",
        },
      },
      error: null,
    });

    const deps = buildDeps();
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(deps as never);

    const response = await request(app)
      .get("/v1/control/profile")
      .set("authorization", "Bearer valid")
      .query({ companyId });

    expect(response.status).toBe(200);
    expect(deps.controlPlaneService.getProfile).toHaveBeenCalledWith(companyId, {
      userId: "user-1",
      email: "user@example.com",
    });
  });

  it("rejects Slack payload with invalid signature when Slack signature header is present", async () => {
    const deps = buildDeps();
    deps.slackEventsService.verifySignature.mockReturnValue(false);
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(deps as never);

    const response = await request(app)
      .post("/v1/events/slack")
      .set("x-slack-signature", "v0=bad")
      .set("x-slack-request-timestamp", "1700000000")
      .send({ type: "event_callback", event_id: "Ev1", event: { type: "message" } });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Invalid Slack signature/i);
  });

  it("returns Slack url verification challenge for valid webhook payload", async () => {
    const deps = buildDeps();
    deps.slackEventsService.verifySignature.mockReturnValue(true);
    deps.slackEventsService.handlePayload.mockResolvedValue({
      kind: "challenge",
      challenge: "challenge-token",
    });
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(deps as never);

    const response = await request(app)
      .post("/v1/events/slack")
      .set("x-slack-signature", "v0=good")
      .set("x-slack-request-timestamp", "1700000000")
      .send({ type: "url_verification", challenge: "challenge-token" });

    expect(response.status).toBe(200);
    expect(response.text).toBe("challenge-token");
  });

  it("rejects Telegram webhook when secret token does not match", async () => {
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(buildDeps() as never);

    const response = await request(app)
      .post("/v1/events/telegram")
      .set("x-telegram-bot-api-secret-token", "wrong-secret")
      .send({ update_id: 1, message: { message_id: 1, date: 1700000000, chat: { id: 1, type: "private" } } });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Invalid Telegram webhook secret/i);
  });

  it("blocks bot invoke when write access is not granted", async () => {
    getUserMock.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          email: "user@example.com",
        },
      },
      error: null,
    });

    const deps = buildDeps();
    deps.controlPlaneService.resolveAccess.mockResolvedValue({ canWrite: false, role: "viewer" });
    const { createApp } = await import("../../src/http/createApp.js");
    const app = createApp(deps as never);

    const response = await request(app)
      .post("/v1/invoke/bot")
      .set("authorization", "Bearer valid")
      .send({
        companyId,
        provider: "telegram",
        channelBindingId,
        actorId: "actor-1",
      });

    expect(response.status).toBe(403);
    expect(deps.botInvokeService.invoke).not.toHaveBeenCalled();
  });
});
