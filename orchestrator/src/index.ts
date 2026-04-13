import "./http/httpContext.js";

import { env } from "./config/env.js";
import { TeamsAdapter } from "./adapters/teamsAdapter.js";
import { SlackAdapter } from "./adapters/slackAdapter.js";
import { TelegramAdapter } from "./adapters/telegramAdapter.js";
import { WebchatAdapter } from "./adapters/webchatAdapter.js";
import { ActionService } from "./services/actionService.js";
import { AccessService } from "./services/accessService.js";
import { BotInvokeService } from "./services/botInvokeService.js";
import { BotTemplateService } from "./services/botTemplateService.js";
import { ControlPlaneService } from "./services/controlPlaneService.js";
import { DeliveryService } from "./services/deliveryService.js";
import { IngressService } from "./services/ingressService.js";
import { McpService } from "./services/mcpService.js";
import { ScheduleMaterializerService } from "./services/scheduleMaterializerService.js";
import { SlackEventsService } from "./services/slackEventsService.js";
import { ToolExecutorService } from "./services/toolExecutorService.js";
import { AssistantExecutionService } from "./services/assistantExecutionService.js";
import { AssistantLlmGatewayService } from "./services/assistantLlmGatewayService.js";
import { AssistantPlannerService } from "./services/assistantPlannerService.js";
import { AssistantQuotaService } from "./services/assistantQuotaService.js";
import { AssistantResolverService } from "./services/assistantResolverService.js";
import { AssistantRuntimeService } from "./services/assistantRuntimeService.js";
import { AssistantSqlCompilerService } from "./services/assistantSqlCompilerService.js";
import { DistributedLock } from "./infra/lock.js";
import { QueueService } from "./infra/queue.js";
import { ApiTokensRepository } from "./infra/repositories/apiTokensRepository.js";
import { BotProfilesRepository } from "./infra/repositories/botProfilesRepository.js";
import { BotSchedulesRepository } from "./infra/repositories/botSchedulesRepository.js";
import { ChannelBindingsRepository } from "./infra/repositories/channelBindingsRepository.js";
import { ConversationsRepository } from "./infra/repositories/conversationsRepository.js";
import { DeliveryJobsRepository } from "./infra/repositories/deliveryJobsRepository.js";
import { IdempotencyRepository } from "./infra/repositories/idempotencyRepository.js";
import { IntegrationSecretsRepository } from "./infra/repositories/integrationSecretsRepository.js";
import { IntegrationLinkTokensRepository } from "./infra/repositories/integrationLinkTokensRepository.js";
import { MessagesRepository } from "./infra/repositories/messagesRepository.js";
import { OAuthStatesRepository } from "./infra/repositories/oauthStatesRepository.js";
import { PendingActionsRepository } from "./infra/repositories/pendingActionsRepository.js";
import { RunsRepository } from "./infra/repositories/runsRepository.js";
import { TelegramIdentitiesRepository } from "./infra/repositories/telegramIdentitiesRepository.js";
import { ToolAuditRepository } from "./infra/repositories/toolAuditRepository.js";
import { redis } from "./infra/redis.js";
import { Scheduler } from "./infra/scheduler.js";
import { Worker } from "./infra/worker.js";
import { createApp } from "./http/createApp.js";
import { logger } from "./telemetry/logger.js";
import { queueLagMsGauge, schedulerDriftMsGauge } from "./telemetry/metrics.js";
import { TelegramOnboardingService } from "./services/telegramOnboardingService.js";

const queueService = new QueueService(redis);
const lock = new DistributedLock(redis);
const runsRepository = new RunsRepository();
const botProfilesRepository = new BotProfilesRepository();
const botSchedulesRepository = new BotSchedulesRepository();
const pendingActionsRepository = new PendingActionsRepository();
const toolAuditRepository = new ToolAuditRepository();
const channelBindingsRepository = new ChannelBindingsRepository();
const conversationsRepository = new ConversationsRepository();
const messagesRepository = new MessagesRepository();
const idempotencyRepository = new IdempotencyRepository();
const deliveryJobsRepository = new DeliveryJobsRepository();
const integrationSecretsRepository = new IntegrationSecretsRepository();
const integrationLinkTokensRepository = new IntegrationLinkTokensRepository();
const telegramIdentitiesRepository = new TelegramIdentitiesRepository();
const apiTokensRepository = new ApiTokensRepository();
const oauthStatesRepository = new OAuthStatesRepository();
const accessService = new AccessService();
const botTemplateService = new BotTemplateService();
const assistantLlmGatewayService = new AssistantLlmGatewayService();
const assistantPlannerService = new AssistantPlannerService(assistantLlmGatewayService);
const assistantResolverService = new AssistantResolverService();
const assistantSqlCompilerService = new AssistantSqlCompilerService();
const assistantExecutionService = new AssistantExecutionService();
const assistantQuotaService = new AssistantQuotaService();

const toolExecutorService = new ToolExecutorService(pendingActionsRepository, toolAuditRepository);

const ingressService = new IngressService(
  channelBindingsRepository,
  conversationsRepository,
  messagesRepository,
  runsRepository,
  idempotencyRepository,
  queueService,
);
const botInvokeService = new BotInvokeService(runsRepository, queueService);
const actionService = new ActionService(pendingActionsRepository, queueService);
const mcpService = new McpService(toolExecutorService);
const slackEventsService = new SlackEventsService(ingressService);
const telegramOnboardingService = new TelegramOnboardingService(
  integrationLinkTokensRepository,
  telegramIdentitiesRepository,
  channelBindingsRepository,
  integrationSecretsRepository,
  idempotencyRepository,
  accessService,
  ingressService,
);
const deliveryService = new DeliveryService([
  new WebchatAdapter(),
  new TelegramAdapter(integrationSecretsRepository),
  new SlackAdapter(integrationSecretsRepository, channelBindingsRepository),
  new TeamsAdapter(),
]);
const assistantRuntimeService = new AssistantRuntimeService({
  runsRepository,
  botProfilesRepository,
  pendingActionsRepository,
  channelBindingsRepository,
  messagesRepository,
  deliveryJobsRepository,
  deliveryService,
  toolAuditRepository,
  plannerService: assistantPlannerService,
  resolverService: assistantResolverService,
  sqlCompilerService: assistantSqlCompilerService,
  executionService: assistantExecutionService,
  quotaService: assistantQuotaService,
});
const scheduleMaterializerService = new ScheduleMaterializerService(
  botSchedulesRepository,
  channelBindingsRepository,
  runsRepository,
  queueService,
);
const controlPlaneService = new ControlPlaneService(
  accessService,
  channelBindingsRepository,
  botProfilesRepository,
  botSchedulesRepository,
  integrationSecretsRepository,
  apiTokensRepository,
  oauthStatesRepository,
  conversationsRepository,
  messagesRepository,
  runsRepository,
  deliveryJobsRepository,
  queueService,
  ingressService,
  botInvokeService,
  telegramOnboardingService,
);

const worker = new Worker(queueService, {
  runsRepository,
  pendingActionsRepository,
  channelBindingsRepository,
  conversationsRepository,
  messagesRepository,
  deliveryJobsRepository,
  deliveryService,
  toolExecutorService,
  toolAuditRepository,
  botTemplateService,
  assistantRuntimeService,
});

const scheduler = new Scheduler(queueService, lock);

const app = createApp({
  ingressService,
  botInvokeService,
  actionService,
  runsRepository,
  mcpService,
  controlPlaneService,
  slackEventsService,
  telegramOnboardingService,
});

const server = app.listen(env.ORCHESTRATOR_PORT, env.ORCHESTRATOR_HOST, () => {
  logger.info(
    {
      host: env.ORCHESTRATOR_HOST,
      port: env.ORCHESTRATOR_PORT,
      schedulerTickMs: env.ORCHESTRATOR_SCHEDULER_TICK_MS,
      workerConcurrency: env.ORCHESTRATOR_WORKER_CONCURRENCY,
    },
    "orchestrator started",
  );
});

worker.start();
scheduler.start((moved, driftMs) => {
  schedulerDriftMsGauge.set(driftMs);
  if (moved > 0) {
    logger.debug({ moved, driftMs }, "scheduler moved due jobs to ready queue");
  }
}, async () => {
  try {
    const createdRuns = await scheduleMaterializerService.materializeDueSchedules();
    if (createdRuns > 0) {
      logger.debug({ createdRuns }, "materialized due schedules");
    }
  } catch (error) {
    logger.error({ error: error instanceof Error ? error.message : "unknown" }, "schedule materialization failed");
  }
});

const queueLagTimer = setInterval(async () => {
  try {
    queueLagMsGauge.set(await queueService.getQueueLagMs());
  } catch (error) {
    logger.warn({ error: error instanceof Error ? error.message : "unknown" }, "failed to sample queue lag");
  }
}, 5_000);

const shutdown = async (signal: string) => {
  logger.info({ signal }, "shutdown started");
  clearInterval(queueLagTimer);
  scheduler.stop();
  await worker.stop();
  await redis.quit();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
  logger.info("shutdown completed");
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
