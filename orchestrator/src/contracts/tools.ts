import { z } from "zod";

export const toolNameSchema = z.enum([
  "assistant.get_context",
  "assistant.read_data",
  "assistant.write_data",
  "assistant.delete_data_request",
  "assistant.delete_data_confirm",
  "assistant.schedule_list",
  "assistant.schedule_upsert",
  "assistant.bot_invoke",
]);

export const readDataRequestSchema = z.object({
  companyId: z.string().uuid(),
  table: z.string().min(1),
  filters: z.record(z.string(), z.string()).default({}),
  limit: z.number().int().min(1).max(500).default(100),
});

export const writeDataRequestSchema = z.object({
  companyId: z.string().uuid(),
  table: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  upsert: z.boolean().default(true),
});

export const deleteDataRequestSchema = z.object({
  companyId: z.string().uuid(),
  table: z.string().min(1),
  filters: z.record(z.string(), z.string()),
  reason: z.string().min(3).max(500).optional(),
  actorId: z.string().min(1),
  runId: z.string().uuid().optional(),
});

export const deleteDataConfirmRequestSchema = z.object({
  pendingActionId: z.string().uuid(),
  actorId: z.string().min(1),
});

export const toolCallEnvelopeSchema = z.object({
  name: toolNameSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type ToolName = z.infer<typeof toolNameSchema>;
export type ReadDataRequest = z.infer<typeof readDataRequestSchema>;
export type WriteDataRequest = z.infer<typeof writeDataRequestSchema>;
export type DeleteDataRequest = z.infer<typeof deleteDataRequestSchema>;
export type DeleteDataConfirmRequest = z.infer<typeof deleteDataConfirmRequestSchema>;
export type ToolCallEnvelope = z.infer<typeof toolCallEnvelopeSchema>;

export type ToolCallResult = {
  ok: boolean;
  data?: unknown;
  error?: string;
};

