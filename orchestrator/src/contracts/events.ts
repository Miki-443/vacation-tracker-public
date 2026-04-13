import { z } from "zod";

export const channelProviderSchema = z.enum(["webchat", "telegram", "slack", "teams"]);

export const mentionSchema = z.object({
  value: z.string().min(1),
  kind: z.enum(["handle", "direct_mention"]).default("handle"),
});

export const incomingEventSchema = z.object({
  id: z.string().min(1),
  source: channelProviderSchema,
  occurredAt: z.string().datetime().optional(),
  channel: z.object({
    id: z.string().min(1),
    type: z.string().min(1).default("channel"),
    threadId: z.string().optional(),
  }),
  actor: z.object({
    id: z.string().min(1),
    displayName: z.string().optional(),
    role: z.string().optional(),
  }),
  message: z.object({
    id: z.string().min(1),
    text: z.string().default(""),
    mentions: z.array(mentionSchema).default([]),
    metadata: z.record(z.string(), z.unknown()).optional(),
  }),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type ChannelProvider = z.infer<typeof channelProviderSchema>;
export type IncomingEvent = z.infer<typeof incomingEventSchema>;

export type EventTriggerType =
  | "schedule"
  | "manual_invoke"
  | "mention"
  | "direct_message"
  | "action_confirm"
  | "action_cancel";

