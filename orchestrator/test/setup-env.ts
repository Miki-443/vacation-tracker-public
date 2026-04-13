process.env.ORCHESTRATOR_ENV ??= "test";
process.env.ORCHESTRATOR_HOST ??= "127.0.0.1";
process.env.ORCHESTRATOR_PORT ??= "18081";
process.env.ORCHESTRATOR_PUBLIC_URL ??= "https://orchestrator.example.com";
process.env.ORCHESTRATOR_TRUSTED_ORIGINS ??=
  "http://localhost:3000,https://minimal-timeoff.online,https://m.minimal-timeoff.online";
process.env.ORCHESTRATOR_LOG_LEVEL ??= "error";
process.env.ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH ??= "50";
process.env.ORCHESTRATOR_JOB_MAX_RETRIES ??= "5";
process.env.ORCHESTRATOR_SECRETS_MASTER_KEY ??= "unit-test-master-key-1234567890";
process.env.ORCHESTRATOR_TELEGRAM_LINK_SECRET ??= "unit-test-telegram-link-secret";
process.env.TELEGRAM_WEBHOOK_SECRET ??= "telegram-secret";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY ??=
  "service-role-key-for-tests-012345678901234567890123";
process.env.SLACK_SIGNING_SECRET ??= "slack-signing-secret";

