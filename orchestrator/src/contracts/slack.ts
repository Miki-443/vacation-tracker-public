import { z } from "zod";

const slackEventSchema = z
  .object({
    type: z.string().min(1),
    text: z.string().optional(),
    user: z.string().optional(),
    bot_id: z.string().optional(),
    channel: z.string().optional(),
    channel_type: z.string().optional(),
    subtype: z.string().optional(),
    ts: z.string().optional(),
    event_ts: z.string().optional(),
    thread_ts: z.string().optional(),
  })
  .passthrough();

const slackUrlVerificationSchema = z
  .object({
    type: z.literal("url_verification"),
    challenge: z.string().min(1),
  })
  .passthrough();

const slackEventCallbackSchema = z
  .object({
    type: z.literal("event_callback"),
    event_id: z.string().min(1),
    event_time: z.number().int().optional(),
    team_id: z.string().optional(),
    event: slackEventSchema,
  })
  .passthrough();

export type SlackUrlVerificationPayload = z.infer<typeof slackUrlVerificationSchema>;
export type SlackEventCallbackPayload = z.infer<typeof slackEventCallbackSchema>;
export type SlackEventPayload = z.infer<typeof slackEventSchema>;

export const isSlackUrlVerificationPayload = (payload: unknown): payload is SlackUrlVerificationPayload =>
  slackUrlVerificationSchema.safeParse(payload).success;

export const isSlackEventCallbackPayload = (payload: unknown): payload is SlackEventCallbackPayload =>
  slackEventCallbackSchema.safeParse(payload).success;

export const parseSlackUrlVerificationPayload = (payload: unknown): SlackUrlVerificationPayload =>
  slackUrlVerificationSchema.parse(payload);

export const parseSlackEventCallbackPayload = (payload: unknown): SlackEventCallbackPayload =>
  slackEventCallbackSchema.parse(payload);
