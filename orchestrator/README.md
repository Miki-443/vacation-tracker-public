# Vacation Tracker Orchestrator

This service is the platform foundation for BOT + AI assistant runtime.

## Responsibilities
- Ingress API for web chat + external channel webhooks.
- Queue + worker + scheduler execution infrastructure.
- MCP tool surface and guarded SQL tool execution.
- Run/audit/pending-action lifecycle persistence in Supabase.

## Scope in this stage
- Control-plane + BOT runtime v1 (contracts + infrastructure + scheduler + template delivery).
- Full AI planning/intent logic is still a later phase.

## Environment variables
- `ORCHESTRATOR_PORT`
- `ORCHESTRATOR_HOST`
- `ORCHESTRATOR_ENV`
- `ORCHESTRATOR_PUBLIC_URL`
- `ORCHESTRATOR_TRUSTED_ORIGINS`
- `ORCHESTRATOR_LOG_LEVEL`
- `ORCHESTRATOR_SCHEDULER_TICK_MS`
- `ORCHESTRATOR_SCHEDULER_BATCH_SIZE`
- `ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH`
- `ORCHESTRATOR_WORKER_CONCURRENCY`
- `ORCHESTRATOR_JOB_MAX_RETRIES`
- `ORCHESTRATOR_DELETE_CONFIRM_TTL_MINUTES`
- `ORCHESTRATOR_ASSISTANT_HANDLE`
- `ORCHESTRATOR_SECRETS_MASTER_KEY`
- `ORCHESTRATOR_TELEGRAM_BOT_TOKEN`
- `ORCHESTRATOR_TELEGRAM_BOT_USERNAME`
- `ORCHESTRATOR_TELEGRAM_LINK_SECRET`
- `ORCHESTRATOR_TELEGRAM_LINK_TTL_MINUTES`
- `REDIS_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` / `SLACK_REDIRECT_URI` (optional)
- `TELEGRAM_WEBHOOK_SECRET` (optional)
- `OPENAI_API_KEY` (optional at this stage)

Telegram onboarding uses one-time signed deep links (`/v1/control/integrations/telegram/connect-link`) and does not require manual `chat_id` input.
Control-plane debug endpoint `POST /v1/control/notifications/debug-now` triggers a notification immediately and returns run/delivery diagnostics.

## Local run
```bash
npm install
npm --prefix orchestrator install
npm run orchestrator:dev
```

## Build
```bash
npm run orchestrator:build
```

## Test
```bash
npm --prefix orchestrator run test
npm --prefix orchestrator run test:coverage
```
