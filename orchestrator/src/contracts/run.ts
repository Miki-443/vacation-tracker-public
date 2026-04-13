import { z } from "zod";

import type { ChannelProvider, EventTriggerType } from "./events.js";

export const runStatusSchema = z.enum([
  "queued",
  "running",
  "awaiting_confirmation",
  "completed",
  "failed",
  "cancelled",
]);

export const runModeSchema = z.enum(["bot", "assistant"]);

export type RunStatus = z.infer<typeof runStatusSchema>;
export type RunMode = z.infer<typeof runModeSchema>;

export type ExecutionContext = {
  companyId: string;
  channelBindingId: string;
  provider: ChannelProvider;
  externalChannelId: string;
  actorId: string;
  actorRole?: string;
  conversationId?: string;
  correlationId: string;
};

export type RunRecord = {
  id: string;
  mode: RunMode;
  triggerType: EventTriggerType;
  status: RunStatus;
  provider: ChannelProvider;
  companyId: string;
  channelBindingId: string;
  conversationId: string | null;
  correlationId: string;
  sourceEventId: string | null;
  createdAt: string;
};

export const runLookupSchema = z.object({
  runId: z.string().uuid(),
});

