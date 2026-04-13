import { randomUUID } from "node:crypto";

import { env } from "../config/env.js";
import type { MemberRole, ScheduleTemplate } from "../contracts/control.js";
import { createCorrelationId, type IngressService } from "./ingressService.js";
import { BotInvokeService } from "./botInvokeService.js";
import { AccessService } from "./accessService.js";
import { BotProfilesRepository } from "../infra/repositories/botProfilesRepository.js";
import { BotSchedulesRepository } from "../infra/repositories/botSchedulesRepository.js";
import { ChannelBindingsRepository } from "../infra/repositories/channelBindingsRepository.js";
import { IntegrationSecretsRepository } from "../infra/repositories/integrationSecretsRepository.js";
import { ApiTokensRepository } from "../infra/repositories/apiTokensRepository.js";
import { OAuthStatesRepository } from "../infra/repositories/oauthStatesRepository.js";
import { ConversationsRepository } from "../infra/repositories/conversationsRepository.js";
import { DeliveryJobsRepository } from "../infra/repositories/deliveryJobsRepository.js";
import { MessagesRepository } from "../infra/repositories/messagesRepository.js";
import { RunsRepository } from "../infra/repositories/runsRepository.js";
import { computeNextRunAt } from "./scheduleTime.js";
import { TelegramOnboardingService } from "./telegramOnboardingService.js";
import { QueueService } from "../infra/queue.js";

type AuthenticatedActor = {
  userId: string;
  email: string | null;
};

const isWritableRole = (role: MemberRole) => role === "moderator" || role === "admin";

type CompanyAccessResult = {
  role: MemberRole;
  canWrite: boolean;
};

const isNotificationProvider = (provider: string) =>
  provider === "telegram" || provider === "slack" || provider === "teams";

export class ControlPlaneService {
  constructor(
    private readonly accessService: AccessService,
    private readonly channelBindingsRepository: ChannelBindingsRepository,
    private readonly botProfilesRepository: BotProfilesRepository,
    private readonly botSchedulesRepository: BotSchedulesRepository,
    private readonly integrationSecretsRepository: IntegrationSecretsRepository,
    private readonly apiTokensRepository: ApiTokensRepository,
    private readonly oauthStatesRepository: OAuthStatesRepository,
    private readonly conversationsRepository: ConversationsRepository,
    private readonly messagesRepository: MessagesRepository,
    private readonly runsRepository: RunsRepository,
    private readonly deliveryJobsRepository: DeliveryJobsRepository,
    private readonly queueService: QueueService,
    private readonly ingressService: IngressService,
    private readonly botInvokeService: BotInvokeService,
    private readonly telegramOnboardingService: TelegramOnboardingService,
  ) {}

  async resolveAccess(companyId: string, actor: AuthenticatedActor): Promise<CompanyAccessResult | null> {
    const access = await this.accessService.resolveCompanyAccess(companyId, actor.userId, actor.email);
    if (!access) {
      return null;
    }
    return access;
  }

  async getProfile(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    const access = await this.mustAccess(companyId, actor, false);
    const webchatBinding = await this.ensureWebchatBinding(companyId);
    const profile = await this.ensureProfile(companyId, webchatBinding.id);

    return {
      companyId,
      role: access.role,
      canWrite: access.canWrite,
      profile: {
        id: profile.id,
        mode: profile.mode,
        assistantHandle: profile.assistant_handle,
        botEnabled: profile.bot_enabled,
        assistantEnabled: profile.assistant_enabled,
        settings: profile.settings ?? {},
      },
    };
  }

  async updateProfile(
    input: {
      companyId: string;
      mode?: "bot" | "assistant" | "hybrid";
      assistantHandle?: string;
      botEnabled?: boolean;
      assistantEnabled?: boolean;
      settings?: {
        aiTokenLimit?: number;
        assistantInstruction?: string;
        executionRole?: "moderator";
        assistantTimezone?: string;
        assistantExecutionMode?: "shadow" | "write";
      };
    },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const webchatBinding = await this.ensureWebchatBinding(input.companyId);
    const existing = await this.ensureProfile(input.companyId, webchatBinding.id);

    const nextProfile = await this.botProfilesRepository.upsertProfile({
      companyId: input.companyId,
      channelBindingId: existing.channel_binding_id,
      mode: input.mode ?? existing.mode,
      assistantHandle: input.assistantHandle ?? existing.assistant_handle,
      botEnabled: input.botEnabled ?? existing.bot_enabled,
      assistantEnabled: input.assistantEnabled ?? existing.assistant_enabled,
      settings: {
        ...(existing.settings ?? {}),
        ...(input.settings ?? {}),
      },
    });

    return {
      companyId: input.companyId,
      profile: {
        id: nextProfile.id,
        mode: nextProfile.mode,
        assistantHandle: nextProfile.assistant_handle,
        botEnabled: nextProfile.bot_enabled,
        assistantEnabled: nextProfile.assistant_enabled,
        settings: nextProfile.settings ?? {},
      },
    };
  }

  async listIntegrations(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    const webchatBinding = await this.ensureWebchatBinding(companyId);
    const bindings = await this.channelBindingsRepository.listByCompany(companyId);
    const telegramBindings = bindings.filter((binding) => binding.provider === "telegram" && binding.status !== "disabled");
    const telegramPrivateBinding = telegramBindings.find((binding) => binding.metadata?.chatType === "private") ?? null;
    const telegramGroupBinding = telegramBindings.find((binding) => binding.metadata?.chatType !== "private") ?? null;
    const telegramGroupCount = telegramBindings.filter((binding) => binding.metadata?.chatType !== "private").length;
    const telegramBinding = telegramGroupBinding ?? telegramPrivateBinding ?? telegramBindings[0] ?? null;
    const slackBinding = bindings.find((binding) => binding.provider === "slack" && binding.status !== "disabled") ?? null;

    return {
      companyId,
      integrations: [
        {
          provider: "webchat",
          connected: true,
          status: webchatBinding.status,
          channelBindingId: webchatBinding.id,
          externalChannelId: webchatBinding.external_channel_id,
        },
        {
          provider: "telegram",
          connected: telegramBindings.length > 0,
          status: telegramBindings.length > 0 ? "active" : "disabled",
          channelBindingId: telegramBinding?.id ?? null,
          externalChannelId: telegramBinding?.external_channel_id ?? null,
          privateConnected: Boolean(telegramPrivateBinding),
          groupCount: telegramGroupCount,
          channelName:
            (telegramBinding?.metadata?.chatTitle as string | undefined) ??
            (telegramBinding?.metadata?.channelName as string | undefined) ??
            null,
        },
        {
          provider: "slack",
          connected: Boolean(slackBinding),
          status: slackBinding?.status ?? "disabled",
          channelBindingId: slackBinding?.id ?? null,
          externalChannelId: slackBinding?.external_channel_id ?? null,
          workspaceName: (slackBinding?.metadata?.teamName as string | undefined) ?? null,
        },
      ],
    };
  }

  async createTelegramConnectLink(
    input: { companyId: string },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const result = await this.telegramOnboardingService.createConnectLink({
      companyId: input.companyId,
      actor: {
        userId: actor.userId,
      },
    });
    return result;
  }

  async disconnectIntegration(
    input: { companyId: string; provider: "telegram" | "slack" },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const bindings = await this.channelBindingsRepository.listByCompany(input.companyId);
    const targetBindings = bindings.filter((entry) => entry.provider === input.provider && entry.status !== "disabled");
    if (targetBindings.length === 0) {
      return { disconnected: false, reason: "not_found" };
    }
    for (const binding of targetBindings) {
      await this.channelBindingsRepository.updateStatus(binding.id, "disabled");
      await this.integrationSecretsRepository.removeByBinding(input.companyId, input.provider, binding.id);
    }
    return { disconnected: true, removedBindings: targetBindings.length };
  }

  async getSlackInstallUrl(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, true);
    if (!env.SLACK_CLIENT_ID || !env.SLACK_REDIRECT_URI) {
      throw new Error("Slack OAuth is not configured on orchestrator.");
    }
    const oauthState = await this.oauthStatesRepository.createSlackState(companyId, actor.userId);
    const url = new URL("https://slack.com/oauth/v2/authorize");
    url.searchParams.set("client_id", env.SLACK_CLIENT_ID);
    url.searchParams.set("scope", "chat:write,app_mentions:read,channels:read,groups:read,im:read,mpim:read");
    url.searchParams.set("redirect_uri", env.SLACK_REDIRECT_URI);
    url.searchParams.set("state", oauthState.state);

    return {
      installUrl: url.toString(),
      expiresAt: oauthState.expires_at,
    };
  }

  async handleSlackCallback(query: { code?: string; state?: string }): Promise<{ html: string; companyId: string | null }> {
    if (!query.code || !query.state) {
      return {
        companyId: null,
        html: "<html><body><h3>Slack connection failed: missing code/state.</h3></body></html>",
      };
    }

    const state = await this.oauthStatesRepository.consumeSlackState(query.state);
    if (!state) {
      return {
        companyId: null,
        html: "<html><body><h3>Slack connection failed: invalid or expired state.</h3></body></html>",
      };
    }

    if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET || !env.SLACK_REDIRECT_URI) {
      return {
        companyId: state.company_id,
        html: "<html><body><h3>Slack OAuth env is not configured.</h3></body></html>",
      };
    }

    const tokenResponse = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: env.SLACK_CLIENT_ID,
        client_secret: env.SLACK_CLIENT_SECRET,
        code: query.code,
        redirect_uri: env.SLACK_REDIRECT_URI,
      }),
    });
    const payload = (await tokenResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (!tokenResponse.ok || payload.ok === false) {
      return {
        companyId: state.company_id,
        html: `<html><body><h3>Slack OAuth exchange failed.</h3><pre>${JSON.stringify(payload)}</pre></body></html>`,
      };
    }

    const token = String(payload.access_token ?? "");
    const team = (payload.team as Record<string, unknown> | undefined) ?? {};
    const incomingWebhook = (payload.incoming_webhook as Record<string, unknown> | undefined) ?? {};
    const teamId = String(team.id ?? "workspace");
    const teamName = String(team.name ?? "Slack Workspace");
    const webhookChannelId = incomingWebhook.channel_id ? String(incomingWebhook.channel_id) : null;
    const discoveredChannel = webhookChannelId ? null : await this.discoverSlackDefaultChannel(token);
    const channelId = webhookChannelId ?? discoveredChannel?.id ?? `default-${teamId}`;
    const externalChannelId = channelId;

    const binding = await this.channelBindingsRepository.upsertBinding({
      companyId: state.company_id,
      provider: "slack",
      externalChannelId,
      status: "active",
      metadata: {
        teamId,
        teamName,
        channelId,
        channelName: (incomingWebhook.channel as string | undefined) ?? discoveredChannel?.name ?? null,
        channelConfigured: Boolean(webhookChannelId ?? discoveredChannel?.id),
      },
    });
    await this.integrationSecretsRepository.upsertSecret({
      companyId: state.company_id,
      provider: "slack",
      channelBindingId: binding.id,
      secretKind: "bot_token",
      plaintext: token,
      actorId: state.actor_id,
    });

    return {
      companyId: state.company_id,
      html: "<html><body><h3>Slack connected successfully. You can close this window.</h3></body></html>",
    };
  }

  async listSchedules(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    const schedules = await this.botSchedulesRepository.listByCompany(companyId);
    return {
      companyId,
      schedules: schedules.map((entry) => ({
        id: entry.id,
        channelBindingId: entry.channel_binding_id,
        name: entry.name,
        cronExpr: entry.cron_expr,
        timezone: entry.timezone,
        template: String((entry.payload?.template as string | undefined) ?? "daily_summary"),
        notifications:
          (entry.payload?.notifications as { daysOff?: boolean; birthdays?: boolean; anniversary?: boolean } | undefined) ??
          {
            daysOff: true,
            birthdays: true,
            anniversary: true,
          },
        isActive: entry.is_active,
        nextRunAt: entry.next_run_at,
        lastRunAt: entry.last_run_at,
      })),
    };
  }

  async upsertSchedule(
    input: {
      companyId: string;
      id?: string;
      channelBindingId: string;
      name: string;
      cronExpr: string;
      timezone: string;
      template: ScheduleTemplate;
      isActive: boolean;
      notifications?: {
        daysOff?: boolean;
        birthdays?: boolean;
        anniversary?: boolean;
      };
    },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const targetBinding = await this.channelBindingsRepository.findById(input.channelBindingId);
    if (!targetBinding || targetBinding.company_id !== input.companyId) {
      throw new Error("Channel binding not found.");
    }
    if (!isNotificationProvider(targetBinding.provider)) {
      throw new Error("Webchat is disabled for BOT notifications. Connect Telegram, Slack, or Teams.");
    }

    let scheduleId = input.id;
    if (!scheduleId && input.name === "Daily Notifications") {
      const companySchedules = await this.botSchedulesRepository.listByCompany(input.companyId);
      const existingForChannel =
        companySchedules.find(
          (entry) => entry.channel_binding_id === input.channelBindingId && entry.name === "Daily Notifications" && entry.is_active,
        ) ??
        companySchedules.find(
          (entry) => entry.channel_binding_id === input.channelBindingId && entry.name === "Daily Notifications",
        ) ??
        null;
      scheduleId = existingForChannel?.id;
    }

    const profile = await this.ensureProfile(input.companyId, (await this.ensureWebchatBinding(input.companyId)).id);
    const nextRunAt = input.isActive ? computeNextRunAt(input.cronExpr, input.timezone, new Date()) : null;
    const schedule = await this.botSchedulesRepository.upsert({
      id: scheduleId,
      companyId: input.companyId,
      channelBindingId: input.channelBindingId,
      profileId: profile.id,
      name: input.name,
      cronExpr: input.cronExpr,
      timezone: input.timezone,
      isActive: input.isActive,
      payload: {
        template: input.template,
        notifications: {
          daysOff: input.notifications?.daysOff ?? true,
          birthdays: input.notifications?.birthdays ?? true,
          anniversary: input.notifications?.anniversary ?? true,
        },
      },
      nextRunAt,
    });

    if (input.name === "Daily Notifications") {
      await this.botProfilesRepository.upsertProfile({
        companyId: input.companyId,
        channelBindingId: profile.channel_binding_id,
        mode: profile.mode,
        assistantHandle: profile.assistant_handle,
        botEnabled: profile.bot_enabled,
        assistantEnabled: profile.assistant_enabled,
        settings: {
          ...(profile.settings ?? {}),
          assistantTimezone: input.timezone,
          aiTokenLimit:
            typeof (profile.settings?.aiTokenLimit) === "number"
              ? Number(profile.settings.aiTokenLimit)
              : 100_000,
        },
      });
    }

    return {
      schedule: {
        id: schedule.id,
        channelBindingId: schedule.channel_binding_id,
        name: schedule.name,
        cronExpr: schedule.cron_expr,
        timezone: schedule.timezone,
        template: String((schedule.payload?.template as string | undefined) ?? "daily_summary"),
        notifications:
          (schedule.payload?.notifications as { daysOff?: boolean; birthdays?: boolean; anniversary?: boolean } | undefined) ??
          {
            daysOff: true,
            birthdays: true,
            anniversary: true,
          },
        isActive: schedule.is_active,
        nextRunAt: schedule.next_run_at,
      },
    };
  }

  async deleteSchedule(input: { companyId: string; id: string }, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    await this.botSchedulesRepository.delete(input.companyId, input.id);
    return { deleted: true };
  }

  async pauseSchedule(input: { companyId: string; id: string }, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    await this.botSchedulesRepository.setActive(input.companyId, input.id, false, null);
    return { paused: true };
  }

  async resumeSchedule(input: { companyId: string; id: string }, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const schedule = await this.botSchedulesRepository.getById(input.id);
    if (!schedule || schedule.company_id !== input.companyId) {
      throw new Error("Schedule not found.");
    }
    const nextRunAt = computeNextRunAt(schedule.cron_expr, schedule.timezone, new Date());
    await this.botSchedulesRepository.setActive(input.companyId, input.id, true, nextRunAt);
    return { resumed: true, nextRunAt };
  }

  async invokeManualBot(
    input: {
      companyId: string;
      channelBindingId: string;
      reason: string;
    },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const binding = await this.channelBindingsRepository.findById(input.channelBindingId);
    if (!binding || binding.company_id !== input.companyId) {
      throw new Error("Channel binding not found.");
    }
    const run = await this.botInvokeService.invoke(
      {
        companyId: input.companyId,
        channelBindingId: input.channelBindingId,
        provider: binding.provider,
        actorId: actor.userId,
        reason: input.reason,
      },
      createCorrelationId(),
    );
    return { runId: run.runId };
  }

  async debugNotifyNow(
    input: {
      companyId: string;
      channelBindingId?: string;
      timezone?: string;
      notifications?: {
        daysOff?: boolean;
        birthdays?: boolean;
        anniversary?: boolean;
      };
    },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);

    const binding = await this.resolveNotificationBinding(input.companyId, input.channelBindingId);
    if (!binding) {
      throw new Error("No active delivery channel is connected.");
    }

    const schedules = await this.botSchedulesRepository.listByCompany(input.companyId);
    const matchingSchedule =
      schedules.find((entry) => entry.channel_binding_id === binding.id && entry.name === "Daily Notifications") ??
      schedules.find((entry) => entry.channel_binding_id === binding.id) ??
      null;

    const timezone = input.timezone ?? matchingSchedule?.timezone ?? "UTC";
    const notifications = {
      daysOff:
        input.notifications?.daysOff ??
        (matchingSchedule?.payload?.notifications as { daysOff?: boolean } | undefined)?.daysOff ??
        true,
      birthdays:
        input.notifications?.birthdays ??
        (matchingSchedule?.payload?.notifications as { birthdays?: boolean } | undefined)?.birthdays ??
        true,
      anniversary:
        input.notifications?.anniversary ??
        (matchingSchedule?.payload?.notifications as { anniversary?: boolean } | undefined)?.anniversary ??
        true,
    };

    const run = await this.runsRepository.createRun({
      mode: "bot",
      triggerType: "manual_invoke",
      status: "queued",
      provider: binding.provider,
      companyId: input.companyId,
      channelBindingId: binding.id,
      conversationId: null,
      correlationId: createCorrelationId(),
      sourceEventId: null,
      inputMessageId: null,
    });

    await this.queueService.enqueueScheduledRun({
      companyId: input.companyId,
      runId: run.id,
      channelBindingId: binding.id,
      provider: binding.provider,
      scheduleId: matchingSchedule?.id ?? `debug-${randomUUID()}`,
      scheduleName: "Debug Notification",
      template: "daily_summary",
      timezone,
      notifications,
      maxRetries: env.ORCHESTRATOR_JOB_MAX_RETRIES,
    });

    const deadline = Date.now() + 15_000;
    let latestRun: Record<string, unknown> | null = null;
    while (Date.now() < deadline) {
      latestRun = await this.runsRepository.getRun(run.id);
      const status = String(latestRun?.status ?? "");
      if (status === "completed" || status === "failed" || status === "cancelled") {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const steps = await this.runsRepository.listSteps(run.id);
    const deliveryJobs = await this.deliveryJobsRepository.listByRun(run.id);
    const status = String(latestRun?.status ?? "queued");

    return {
      runId: run.id,
      status,
      completed: status === "completed",
      provider: binding.provider,
      externalChannelId: binding.external_channel_id,
      timezone,
      notifications,
      errorCode: latestRun?.error_code ?? null,
      errorMessage: latestRun?.error_message ?? null,
      steps,
      deliveryJobs,
    };
  }

  async listApiClients(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    return {
      companyId,
      clients: await this.apiTokensRepository.listClients(companyId),
      tokens: await this.apiTokensRepository.listTokens(companyId),
    };
  }

  async createApiClient(
    input: { companyId: string; name: string; scopes: string[] },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const client = await this.apiTokensRepository.createClient({
      companyId: input.companyId,
      name: input.name,
      scopes: input.scopes,
      actorId: actor.userId,
    });
    return { client };
  }

  async createApiToken(
    input: { companyId: string; apiClientId: string; label: string; scopes: string[] },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const result = await this.apiTokensRepository.createToken({
      companyId: input.companyId,
      apiClientId: input.apiClientId,
      label: input.label,
      scopes: input.scopes,
      actorId: actor.userId,
    });
    return {
      token: {
        id: result.record.id,
        prefix: result.record.token_prefix,
        value: result.plaintext,
        createdAt: result.record.created_at,
      },
    };
  }

  async revokeApiToken(
    input: { companyId: string; tokenId: string },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    await this.apiTokensRepository.revokeToken(input.companyId, input.tokenId);
    return { revoked: true };
  }

  async getWebhooks(companyId: string, actor: AuthenticatedActor): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    const base = this.publicUrl();
    return {
      companyId,
      webhooks: {
        webchat: `${base}/v1/events/webchat`,
        telegram: `${base}/v1/events/telegram`,
        slack: `${base}/v1/events/slack`,
        teams: `${base}/v1/events/teams`,
      },
      mcp: `${base}/v1/mcp`,
      streamBase: `${base}/v1/stream/{conversation_id}`,
      healthz: `${base}/healthz`,
    };
  }

  async listWebchatConversations(companyId: string, actor: AuthenticatedActor, limit: number): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    const rows = await this.conversationsRepository.listForCompany(companyId, limit);
    return {
      companyId,
      conversations: rows,
    };
  }

  async listWebchatMessages(
    companyId: string,
    conversationId: string,
    actor: AuthenticatedActor,
    limit: number,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(companyId, actor, false);
    const rows = await this.messagesRepository.listConversationMessages(companyId, conversationId, limit);
    return {
      companyId,
      conversationId,
      messages: rows,
    };
  }

  async sendWebchatMessage(
    input: { companyId: string; channelBindingId: string; conversationId?: string; text: string },
    actor: AuthenticatedActor,
  ): Promise<Record<string, unknown>> {
    await this.mustAccess(input.companyId, actor, true);
    const binding = await this.channelBindingsRepository.findById(input.channelBindingId);
    if (!binding || binding.company_id !== input.companyId || binding.provider !== "webchat") {
      throw new Error("Webchat channel binding not found.");
    }

    const event = {
      id: randomUUID(),
      source: "webchat" as const,
      occurredAt: new Date().toISOString(),
      channel: {
        id: binding.external_channel_id,
        type: "channel",
        threadId: input.conversationId ?? binding.external_channel_id,
      },
      actor: {
        id: actor.userId,
        displayName: actor.email ?? "workspace-user",
      },
      message: {
        id: randomUUID(),
        text: input.text,
        mentions: [],
      },
    };

    const result = await this.ingressService.handleEvent({
      event,
      correlationId: createCorrelationId(),
      idempotencyKey: undefined,
    });
    return {
      accepted: result.accepted,
      duplicated: result.duplicated,
      runId: result.runId ?? null,
    };
  }

  private async ensureWebchatBinding(companyId: string) {
    return this.channelBindingsRepository.upsertBinding({
      companyId,
      provider: "webchat",
      externalChannelId: `company:${companyId}:webchat`,
      status: "active",
      metadata: {
        type: "in_app_admin_chat",
      },
    });
  }

  private async ensureProfile(companyId: string, channelBindingId: string) {
    const existing = await this.botProfilesRepository.getByCompany(companyId);
    if (existing) {
      return existing;
    }
    return this.botProfilesRepository.upsertProfile({
      companyId,
      channelBindingId,
      mode: "assistant",
      assistantHandle: env.ORCHESTRATOR_ASSISTANT_HANDLE,
      botEnabled: true,
      assistantEnabled: true,
      settings: {},
    });
  }

  private async mustAccess(companyId: string, actor: AuthenticatedActor, write: boolean): Promise<CompanyAccessResult> {
    const access = await this.accessService.resolveCompanyAccess(companyId, actor.userId, actor.email);
    if (!access) {
      throw new Error("FORBIDDEN");
    }
    if (write && !isWritableRole(access.role)) {
      throw new Error("FORBIDDEN_WRITE");
    }
    return access;
  }

  private publicUrl(): string {
    return env.ORCHESTRATOR_PUBLIC_URL ?? "http://localhost:8081";
  }

  private async resolveNotificationBinding(companyId: string, explicitBindingId?: string) {
    if (explicitBindingId) {
      const binding = await this.channelBindingsRepository.findById(explicitBindingId);
      if (binding && binding.company_id === companyId && binding.status === "active" && isNotificationProvider(binding.provider)) {
        return binding;
      }
      throw new Error("Notification channel must be active Telegram, Slack, or Teams.");
    }

    const bindings = await this.channelBindingsRepository.listByCompany(companyId);
    const active = bindings.filter((entry) => entry.status === "active");

    const byProvider = (provider: "telegram" | "slack" | "teams") => active.filter((entry) => entry.provider === provider);

    const telegramBindings = byProvider("telegram");
    const telegramGroup = telegramBindings.find((entry) => entry.metadata?.chatType !== "private");
    if (telegramGroup) {
      return telegramGroup;
    }
    const telegramPrivate = telegramBindings.find((entry) => entry.metadata?.chatType === "private");
    if (telegramPrivate) {
      return telegramPrivate;
    }
    const slackBindings = byProvider("slack");
    if (slackBindings.length > 0) {
      return slackBindings[0];
    }
    const teamsBindings = byProvider("teams");
    if (teamsBindings.length > 0) {
      return teamsBindings[0];
    }
    return null;
  }

  private async discoverSlackDefaultChannel(
    token: string,
  ): Promise<{ id: string; name: string | null } | null> {
    const response = await fetch(
      "https://slack.com/api/users.conversations?types=public_channel,private_channel&exclude_archived=true&limit=200",
      {
        method: "GET",
        headers: {
          authorization: `Bearer ${token}`,
        },
      },
    );
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      channels?: Array<{ id?: string; name?: string; is_archived?: boolean }>;
    };
    if (!response.ok || payload.ok === false || !Array.isArray(payload.channels)) {
      return null;
    }

    const candidates = payload.channels.filter((entry) => entry.id && !entry.is_archived);
    if (candidates.length === 0) {
      return null;
    }

    const preferred =
      candidates.find((entry) => typeof entry.name === "string" && entry.name.toLowerCase() === "general") ??
      candidates[0];
    return {
      id: String(preferred.id),
      name: preferred.name ? String(preferred.name) : null,
    };
  }
}
