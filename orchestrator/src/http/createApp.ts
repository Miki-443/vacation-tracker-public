import express from "express";
import { z } from "zod";

import {
  companyQuerySchema,
  createApiClientSchema,
  createApiTokenSchema,
  debugNotifyNowSchema,
  integrationDisconnectSchema,
  manualInvokeSchema,
  revokeApiTokenSchema,
  scheduleActionSchema,
  slackInstallUrlSchema,
  telegramConnectLinkSchema,
  updateProfileSchema,
  upsertScheduleSchema,
  webchatConversationQuerySchema,
  webchatMessagesQuerySchema,
  webchatSendSchema,
} from "../contracts/control.js";
import { incomingEventSchema, type ChannelProvider } from "../contracts/events.js";
import { isTelegramUpdatePayload } from "../contracts/telegram.js";
import { runLookupSchema } from "../contracts/run.js";
import { env } from "../config/env.js";
import { actionCommandSchema } from "../services/actionService.js";
import { botInvokeRequestSchema } from "../services/botInvokeService.js";
import { logger } from "../telemetry/logger.js";
import { controlApiRequestsTotal, getMetricsSnapshot } from "../telemetry/metrics.js";
import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import { correlationIdMiddleware } from "./middleware/correlationId.js";
import { metricsMiddleware } from "./middleware/metrics.js";
import type { IngressService } from "../services/ingressService.js";
import type { BotInvokeService } from "../services/botInvokeService.js";
import type { ActionService } from "../services/actionService.js";
import type { RunsRepository } from "../infra/repositories/runsRepository.js";
import type { McpService } from "../services/mcpService.js";
import type { ControlPlaneService } from "../services/controlPlaneService.js";
import type { SlackEventsService } from "../services/slackEventsService.js";
import type { TelegramOnboardingService } from "../services/telegramOnboardingService.js";

type AppDependencies = {
  ingressService: IngressService;
  botInvokeService: BotInvokeService;
  actionService: ActionService;
  runsRepository: RunsRepository;
  mcpService: McpService;
  controlPlaneService: ControlPlaneService;
  slackEventsService: SlackEventsService;
  telegramOnboardingService: TelegramOnboardingService;
};

const parseBody = <S extends z.ZodTypeAny>(schema: S, body: unknown): z.output<S> => schema.parse(body);

const parseEventWithSource = (source: ChannelProvider, body: unknown) =>
  incomingEventSchema.parse({
    ...(body as Record<string, unknown>),
    source,
  });

const parseTrustedOrigins = () =>
  new Set(
    env.ORCHESTRATOR_TRUSTED_ORIGINS.split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  );

const trustedOrigins = parseTrustedOrigins();

const getBearerToken = (authorizationHeader: string | undefined) => {
  if (!authorizationHeader) {
    return null;
  }
  const [type, token] = authorizationHeader.split(" ");
  if (type?.toLowerCase() !== "bearer" || !token) {
    return null;
  }
  return token;
};

const toHttpStatus = (error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  if (message === "FORBIDDEN" || message === "FORBIDDEN_WRITE") {
    return 403;
  }
  if (message.includes("not found")) {
    return 404;
  }
  return 400;
};

export const createApp = (deps: AppDependencies) => {
  const app = express();

  app.use(
    express.json({
      limit: "2mb",
      verify: (request, _response, buffer) => {
        (request as express.Request & { rawBody?: string }).rawBody = buffer.toString("utf8");
      },
    }),
  );
  app.use(correlationIdMiddleware);
  app.use((request, _response, next) => {
    const rawBody = (request as express.Request & { rawBody?: string }).rawBody;
    if (rawBody) {
      request.context.rawBody = rawBody;
    }
    next();
  });
  app.use(metricsMiddleware);

  app.use((request, response, next) => {
    const origin = request.header("origin");
    if (origin && trustedOrigins.has(origin)) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
      response.setHeader("Access-Control-Allow-Headers", "authorization, content-type, x-idempotency-key, x-correlation-id");
      response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    }
    if (request.method === "OPTIONS") {
      response.status(204).end();
      return;
    }
    next();
  });

  const requireAuth = async (request: express.Request, response: express.Response) => {
    const token = getBearerToken(request.header("authorization") ?? undefined);
    if (!token) {
      response.status(401).json({ error: "Missing bearer token." });
      return null;
    }
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      response.status(401).json({ error: "Invalid auth token." });
      return null;
    }
    const authUser = {
      userId: data.user.id,
      email: data.user.email ?? null,
    };
    request.context.authUser = authUser;
    return authUser;
  };

  app.get("/healthz", (_request, response) => {
    response.json({ ok: true, service: "vacation-tracker-orchestrator" });
  });

  app.get("/metrics", async (_request, response) => {
    response.setHeader("content-type", "text/plain; version=0.0.4");
    response.send(await getMetricsSnapshot());
  });

  const registerEventRoute = (provider: ChannelProvider) => {
    app.post(`/v1/events/${provider}`, async (request, response) => {
      try {
        const event = parseEventWithSource(provider, request.body);
        const result = await deps.ingressService.handleEvent({
          event,
          idempotencyKey: request.header("x-idempotency-key") ?? undefined,
          correlationId: request.context.correlationId,
        });
        response.status(result.accepted ? 202 : 404).json(result);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid event";
        logger.warn({ provider, error: message }, "event ingestion rejected");
        response.status(400).json({ error: message });
      }
    });
  };

  registerEventRoute("webchat");
  registerEventRoute("teams");

  app.post("/v1/events/slack", async (request, response) => {
    try {
      const slackType =
        typeof request.body === "object" && request.body && "type" in request.body
          ? String((request.body as Record<string, unknown>).type)
          : null;
      const isRawSlackPayload = slackType === "url_verification" || slackType === "event_callback";

      if (isRawSlackPayload || request.header("x-slack-signature")) {
        const verified = deps.slackEventsService.verifySignature({
          rawBody: request.context.rawBody ?? JSON.stringify(request.body ?? {}),
          signature: request.header("x-slack-signature") ?? undefined,
          timestamp: request.header("x-slack-request-timestamp") ?? undefined,
        });

        if (!verified) {
          response.status(401).json({ error: "Invalid Slack signature." });
          return;
        }

        const handled = await deps.slackEventsService.handlePayload(request.body, request.context.correlationId);
        if (handled.kind === "challenge") {
          response.status(200).type("text/plain").send(handled.challenge);
          return;
        }
        response.status(200).json(handled);
        return;
      }

      const event = parseEventWithSource("slack", request.body);
      const result = await deps.ingressService.handleEvent({
        event,
        idempotencyKey: request.header("x-idempotency-key") ?? undefined,
        correlationId: request.context.correlationId,
      });
      response.status(result.accepted ? 202 : 404).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid slack payload";
      logger.warn({ provider: "slack", error: message }, "slack ingestion rejected");
      response.status(400).json({ error: message });
    }
  });

  app.post("/v1/events/telegram", async (request, response) => {
    try {
      if (
        env.TELEGRAM_WEBHOOK_SECRET &&
        request.header("x-telegram-bot-api-secret-token") !== env.TELEGRAM_WEBHOOK_SECRET
      ) {
        response.status(401).json({ error: "Invalid Telegram webhook secret." });
        return;
      }

      if (isTelegramUpdatePayload(request.body)) {
        const result = await deps.telegramOnboardingService.handleUpdate(request.body, request.context.correlationId);
        response.status(200).json(result);
        return;
      }

      const event = parseEventWithSource("telegram", request.body);
      const result = await deps.ingressService.handleEvent({
        event,
        idempotencyKey: request.header("x-idempotency-key") ?? undefined,
        correlationId: request.context.correlationId,
      });
      response.status(result.accepted ? 202 : 404).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid telegram payload";
      logger.warn({ provider: "telegram", error: message }, "telegram ingestion rejected");
      response.status(400).json({ error: message });
    }
  });

  app.post("/v1/invoke/bot", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(botInvokeRequestSchema, request.body);
      const access = await deps.controlPlaneService.resolveAccess(payload.companyId, authUser);
      if (!access?.canWrite) {
        response.status(403).json({ error: "Forbidden." });
        return;
      }
      const result = await deps.botInvokeService.invoke(payload, request.context.correlationId);
      response.status(202).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid invoke payload";
      response.status(400).json({ error: message });
    }
  });

  app.post("/v1/actions/:pending_action_id/confirm", async (request, response) => {
    try {
      const command = parseBody(actionCommandSchema, request.body);
      const result = await deps.actionService.confirm(request.params.pending_action_id, command);
      response.status(result.accepted ? 202 : 409).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid confirm payload";
      response.status(400).json({ error: message });
    }
  });

  app.post("/v1/actions/:pending_action_id/cancel", async (request, response) => {
    try {
      const command = parseBody(actionCommandSchema, request.body);
      const result = await deps.actionService.cancel(request.params.pending_action_id, command);
      response.status(result.accepted ? 202 : 409).json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid cancel payload";
      response.status(400).json({ error: message });
    }
  });

  app.get("/v1/runs/:run_id", async (request, response) => {
    try {
      const lookup = parseBody(runLookupSchema, { runId: request.params.run_id });
      const run = await deps.runsRepository.getRun(lookup.runId);
      if (!run) {
        response.status(404).json({ error: "Run not found." });
        return;
      }
      response.json(run);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid run id";
      response.status(400).json({ error: message });
    }
  });

  app.get("/v1/stream/:conversation_id", async (request, response) => {
    response.setHeader("Content-Type", "text/event-stream");
    response.setHeader("Cache-Control", "no-cache");
    response.setHeader("Connection", "keep-alive");
    response.flushHeaders?.();

    const conversationId = request.params.conversation_id;
    let heartbeat: NodeJS.Timeout | null = null;

    const send = (event: string, payload: unknown) => {
      response.write(`event: ${event}\n`);
      response.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    send("ready", {
      conversationId,
      message: "SSE stream initialized.",
    });

    heartbeat = setInterval(() => {
      send("heartbeat", { ts: Date.now() });
    }, 20_000);

    response.on("close", () => {
      if (heartbeat) {
        clearInterval(heartbeat);
      }
      response.end();
    });
  });

  app.post("/v1/mcp", async (request, response) => {
    try {
      const result = await deps.mcpService.handle(request.body);
      response.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid MCP request";
      response.status(400).json({
        error: {
          code: -32600,
          message,
        },
      });
    }
  });

  app.get("/v1/control/profile", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(companyQuerySchema, request.query);
      const result = await deps.controlPlaneService.getProfile(query.companyId, authUser);
      controlApiRequestsTotal.inc({ route: "profile:get", outcome: "ok" });
      response.json(result);
    } catch (error) {
      controlApiRequestsTotal.inc({ route: "profile:get", outcome: "error" });
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid profile query" });
    }
  });

  app.put("/v1/control/profile", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(updateProfileSchema, request.body);
      const result = await deps.controlPlaneService.updateProfile(payload, authUser);
      controlApiRequestsTotal.inc({ route: "profile:put", outcome: "ok" });
      response.json(result);
    } catch (error) {
      controlApiRequestsTotal.inc({ route: "profile:put", outcome: "error" });
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid profile payload" });
    }
  });

  app.get("/v1/control/integrations", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(companyQuerySchema, request.query);
      response.json(await deps.controlPlaneService.listIntegrations(query.companyId, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid integrations query" });
    }
  });

  app.post("/v1/control/integrations/telegram/connect-link", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(telegramConnectLinkSchema, request.body);
      response.json(await deps.controlPlaneService.createTelegramConnectLink(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid telegram connect-link payload" });
    }
  });

  app.post("/v1/control/integrations/telegram/disconnect", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(integrationDisconnectSchema, request.body);
      response.json(await deps.controlPlaneService.disconnectIntegration({ companyId: payload.companyId, provider: "telegram" }, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid telegram disconnect payload" });
    }
  });

  app.post("/v1/control/integrations/slack/install-url", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(slackInstallUrlSchema, request.body);
      response.json(await deps.controlPlaneService.getSlackInstallUrl(payload.companyId, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid slack install payload" });
    }
  });

  app.get("/v1/control/integrations/slack/callback", async (request, response) => {
    const code = typeof request.query.code === "string" ? request.query.code : undefined;
    const state = typeof request.query.state === "string" ? request.query.state : undefined;
    const result = await deps.controlPlaneService.handleSlackCallback({ code, state });
    response.setHeader("content-type", "text/html; charset=utf-8");
    response.send(result.html);
  });

  app.post("/v1/control/integrations/slack/disconnect", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(integrationDisconnectSchema, request.body);
      response.json(await deps.controlPlaneService.disconnectIntegration({ companyId: payload.companyId, provider: "slack" }, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid slack disconnect payload" });
    }
  });

  app.get("/v1/control/schedules", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(companyQuerySchema, request.query);
      response.json(await deps.controlPlaneService.listSchedules(query.companyId, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedules query" });
    }
  });

  app.post("/v1/control/schedules", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(upsertScheduleSchema, request.body);
      response.json(await deps.controlPlaneService.upsertSchedule(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedule payload" });
    }
  });

  app.put("/v1/control/schedules/:id", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(upsertScheduleSchema, { ...request.body, id: request.params.id });
      response.json(await deps.controlPlaneService.upsertSchedule(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedule payload" });
    }
  });

  app.delete("/v1/control/schedules/:id", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(scheduleActionSchema, { ...request.query, id: request.params.id });
      response.json(await deps.controlPlaneService.deleteSchedule(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedule delete payload" });
    }
  });

  app.post("/v1/control/schedules/:id/pause", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(scheduleActionSchema, { ...request.body, id: request.params.id });
      response.json(await deps.controlPlaneService.pauseSchedule(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedule pause payload" });
    }
  });

  app.post("/v1/control/schedules/:id/resume", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(scheduleActionSchema, { ...request.body, id: request.params.id });
      response.json(await deps.controlPlaneService.resumeSchedule(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid schedule resume payload" });
    }
  });

  app.post("/v1/control/invoke/bot", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(manualInvokeSchema, request.body);
      response.json(await deps.controlPlaneService.invokeManualBot(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid manual invoke payload" });
    }
  });

  app.post("/v1/control/notifications/debug-now", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(debugNotifyNowSchema, request.body);
      response.json(await deps.controlPlaneService.debugNotifyNow(payload, authUser));
    } catch (error) {
      response
        .status(toHttpStatus(error))
        .json({ error: error instanceof Error ? error.message : "Invalid debug notification payload" });
    }
  });

  app.get("/v1/control/api-clients", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(companyQuerySchema, request.query);
      response.json(await deps.controlPlaneService.listApiClients(query.companyId, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid api-clients query" });
    }
  });

  app.post("/v1/control/api-clients", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(createApiClientSchema, request.body);
      response.json(await deps.controlPlaneService.createApiClient(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid api-client payload" });
    }
  });

  app.post("/v1/control/api-tokens", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(createApiTokenSchema, request.body);
      response.json(await deps.controlPlaneService.createApiToken(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid api-token payload" });
    }
  });

  app.post("/v1/control/api-tokens/:id/revoke", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(revokeApiTokenSchema, { ...request.body, tokenId: request.params.id });
      response.json(await deps.controlPlaneService.revokeApiToken(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid token revoke payload" });
    }
  });

  app.get("/v1/control/webhooks", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(companyQuerySchema, request.query);
      response.json(await deps.controlPlaneService.getWebhooks(query.companyId, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid webhooks query" });
    }
  });

  app.get("/v1/control/webchat/conversations", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(webchatConversationQuerySchema, request.query);
      response.json(await deps.controlPlaneService.listWebchatConversations(query.companyId, authUser, query.limit));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid webchat conversations query" });
    }
  });

  app.get("/v1/control/webchat/messages", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const query = parseBody(webchatMessagesQuerySchema, request.query);
      response.json(await deps.controlPlaneService.listWebchatMessages(query.companyId, query.conversationId, authUser, query.limit));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid webchat messages query" });
    }
  });

  app.post("/v1/control/webchat/send", async (request, response) => {
    const authUser = await requireAuth(request, response);
    if (!authUser) {
      return;
    }
    try {
      const payload = parseBody(webchatSendSchema, request.body);
      response.json(await deps.controlPlaneService.sendWebchatMessage(payload, authUser));
    } catch (error) {
      response.status(toHttpStatus(error)).json({ error: error instanceof Error ? error.message : "Invalid webchat send payload" });
    }
  });

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const message = error instanceof Error ? error.message : "Unhandled error";
    logger.error({ error: message }, "unhandled orchestrator error");
    response.status(500).json({ error: "Internal server error." });
  });

  return app;
};
