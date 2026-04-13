import { z } from "zod";

const envSchema = z.object({
  ORCHESTRATOR_PORT: z.coerce.number().int().positive().default(8081),
  ORCHESTRATOR_HOST: z.string().min(1).default("0.0.0.0"),
  ORCHESTRATOR_ENV: z.enum(["development", "test", "production"]).default("development"),
  ORCHESTRATOR_PUBLIC_URL: z.string().url().optional(),
  ORCHESTRATOR_TRUSTED_ORIGINS: z
    .string()
    .default("https://minimal-timeoff.online,https://m.minimal-timeoff.online,http://localhost:3000"),
  ORCHESTRATOR_LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  ORCHESTRATOR_SCHEDULER_TICK_MS: z.coerce.number().int().min(1000).default(5000),
  ORCHESTRATOR_SCHEDULER_BATCH_SIZE: z.coerce.number().int().min(1).max(1000).default(100),
  ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH: z.coerce.number().int().min(1).max(500).default(50),
  ORCHESTRATOR_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(8),
  ORCHESTRATOR_JOB_MAX_RETRIES: z.coerce.number().int().min(0).max(20).default(5),
  ORCHESTRATOR_DELETE_CONFIRM_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  ORCHESTRATOR_ASSISTANT_HANDLE: z.string().min(2).default("@assistant"),
  ORCHESTRATOR_SECRETS_MASTER_KEY: z.string().min(16).default("change-me-orchestrator-secrets-key"),
  ORCHESTRATOR_TELEGRAM_BOT_TOKEN: z.string().min(20).optional(),
  ORCHESTRATOR_TELEGRAM_BOT_USERNAME: z.string().min(3).default("minimal_timeoff_bot"),
  ORCHESTRATOR_TELEGRAM_LINK_SECRET: z.string().min(16).optional(),
  ORCHESTRATOR_TELEGRAM_LINK_TTL_MINUTES: z.coerce.number().int().min(1).max(120).default(10),
  REDIS_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(30),
  SLACK_CLIENT_ID: z.string().min(3).optional(),
  SLACK_CLIENT_SECRET: z.string().min(8).optional(),
  SLACK_REDIRECT_URI: z.string().url().optional(),
  SLACK_SIGNING_SECRET: z.string().min(8).optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(8).optional(),
  OPENAI_API_KEY: z.string().min(20).optional(),
  OPENROUTER_API: z.string().min(20).optional(),
  OPENROUTER_API_KEY: z.string().min(20).optional(),
  OPENROUTER_BASE_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_MODEL_PRIMARY: z.string().min(3).default("openai/gpt-5-nano"),
  OPENROUTER_MODEL_FALLBACK: z.string().min(3).default("deepseek/deepseek-chat"),
  ORCHESTRATOR_AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  ORCHESTRATOR_ASSISTANT_EXECUTION_MODE: z.enum(["shadow", "write"]).default("shadow"),
});

export type OrchestratorEnv = z.infer<typeof envSchema>;

export const env = envSchema.parse(process.env);
