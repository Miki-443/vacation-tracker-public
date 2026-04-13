import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client";

const register = new Registry();

collectDefaultMetrics({ register, prefix: "orchestrator_" });

export const queueLagMsGauge = new Gauge({
  name: "orchestrator_queue_lag_ms",
  help: "Queue lag in milliseconds for ready jobs",
  registers: [register],
});

export const schedulerDriftMsGauge = new Gauge({
  name: "orchestrator_scheduler_drift_ms",
  help: "Scheduler drift in milliseconds between due time and enqueue time",
  registers: [register],
});

export const runLatencyMs = new Histogram({
  name: "orchestrator_run_latency_ms",
  help: "Run completion latency in milliseconds",
  buckets: [50, 100, 250, 500, 1000, 2000, 5000, 15000, 30000, 60000],
  registers: [register],
});

export const deliveryTotal = new Counter({
  name: "orchestrator_delivery_total",
  help: "Delivery attempts by provider and outcome",
  labelNames: ["provider", "outcome"] as const,
  registers: [register],
});

export const toolCallsTotal = new Counter({
  name: "orchestrator_tool_calls_total",
  help: "Tool calls grouped by tool and outcome",
  labelNames: ["tool", "outcome"] as const,
  registers: [register],
});

export const llmCallsTotal = new Counter({
  name: "orchestrator_llm_calls_total",
  help: "LLM call attempts grouped by model and outcome",
  labelNames: ["model", "outcome"] as const,
  registers: [register],
});

export const llmTokensTotal = new Counter({
  name: "orchestrator_llm_tokens_total",
  help: "LLM token usage grouped by token kind",
  labelNames: ["kind"] as const,
  registers: [register],
});

export const assistantCommandsTotal = new Counter({
  name: "orchestrator_assistant_commands_total",
  help: "Assistant command outcomes",
  labelNames: ["outcome"] as const,
  registers: [register],
});

export const controlApiRequestsTotal = new Counter({
  name: "orchestrator_control_api_requests_total",
  help: "Control API requests by route and outcome",
  labelNames: ["route", "outcome"] as const,
  registers: [register],
});

export const scheduleMaterializationLatencyMs = new Histogram({
  name: "orchestrator_schedule_materialization_latency_ms",
  help: "Latency for schedule materialization cycle",
  buckets: [10, 25, 50, 100, 250, 500, 1000, 2000, 5000],
  registers: [register],
});

export const scheduleMissTotal = new Counter({
  name: "orchestrator_schedule_miss_total",
  help: "Total count of schedules materialized later than SLA",
  registers: [register],
});

export const deliveryProviderFailTotal = new Counter({
  name: "orchestrator_delivery_provider_fail_total",
  help: "Delivery provider failures grouped by provider",
  labelNames: ["provider"] as const,
  registers: [register],
});

export const secretDecryptFailTotal = new Counter({
  name: "orchestrator_secret_decrypt_fail_total",
  help: "Secret decrypt failures",
  registers: [register],
});

export const httpRequestsTotal = new Counter({
  name: "orchestrator_http_requests_total",
  help: "HTTP request count by method, route and status",
  labelNames: ["method", "route", "status"] as const,
  registers: [register],
});

export const httpRequestLatencyMs = new Histogram({
  name: "orchestrator_http_request_latency_ms",
  help: "HTTP request latency by method and route",
  labelNames: ["method", "route"] as const,
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2000, 5000],
  registers: [register],
});

export const getMetricsSnapshot = async () => register.metrics();
