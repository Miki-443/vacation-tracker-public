import { z } from "zod";

export const roleSchema = z.enum(["viewer", "moderator", "admin"]);
export type MemberRole = z.infer<typeof roleSchema>;

export const botModeSchema = z.enum(["bot", "assistant", "hybrid"]);
export type BotMode = z.infer<typeof botModeSchema>;

export const scheduleTemplateSchema = z.enum([
  "daily_summary",
  "weekly_summary",
  "upcoming_timeoff_reminder",
  "anomaly_report",
]);
export type ScheduleTemplate = z.infer<typeof scheduleTemplateSchema>;

export const updateProfileSchema = z.object({
  companyId: z.string().uuid(),
  mode: botModeSchema.optional(),
  assistantHandle: z.string().min(2).max(64).optional(),
  botEnabled: z.boolean().optional(),
  assistantEnabled: z.boolean().optional(),
  settings: z
    .object({
      aiTokenLimit: z.coerce.number().int().min(256).max(200_000).optional(),
      assistantInstruction: z.string().min(0).max(5000).optional(),
      executionRole: z.literal("moderator").optional(),
      assistantTimezone: z.string().min(2).max(64).optional(),
      assistantExecutionMode: z.enum(["shadow", "write"]).optional(),
    })
    .optional(),
});

export const companyQuerySchema = z.object({
  companyId: z.string().uuid(),
});

export const telegramConnectLinkSchema = z.object({
  companyId: z.string().uuid(),
});

export const integrationDisconnectSchema = z.object({
  companyId: z.string().uuid(),
});

export const slackInstallUrlSchema = z.object({
  companyId: z.string().uuid(),
});

export const scheduleNotificationsSchema = z.object({
  daysOff: z.boolean().default(true),
  birthdays: z.boolean().default(true),
  anniversary: z.boolean().default(true),
});

export const upsertScheduleSchema = z.object({
  companyId: z.string().uuid(),
  id: z.string().uuid().optional(),
  channelBindingId: z.string().uuid(),
  name: z.string().min(2).max(80),
  cronExpr: z.string().min(5).max(100),
  timezone: z.string().min(2).max(64).default("UTC"),
  template: scheduleTemplateSchema,
  isActive: z.boolean().default(true),
  notifications: scheduleNotificationsSchema.optional(),
});

export const scheduleActionSchema = z.object({
  companyId: z.string().uuid(),
  id: z.string().uuid(),
});

export const manualInvokeSchema = z.object({
  companyId: z.string().uuid(),
  channelBindingId: z.string().uuid(),
  reason: z.string().min(3).max(500).default("manual invoke"),
});

export const debugNotifyNowSchema = z.object({
  companyId: z.string().uuid(),
  channelBindingId: z.string().uuid().optional(),
  timezone: z.string().min(2).max(64).optional(),
  notifications: scheduleNotificationsSchema.optional(),
});

export const createApiClientSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(2).max(64),
  scopes: z.array(z.string().min(1)).min(1).max(20),
});

export const createApiTokenSchema = z.object({
  companyId: z.string().uuid(),
  apiClientId: z.string().uuid(),
  label: z.string().min(2).max(64),
  scopes: z.array(z.string().min(1)).min(1).max(20),
});

export const revokeApiTokenSchema = z.object({
  companyId: z.string().uuid(),
  tokenId: z.string().uuid(),
});

export const webchatConversationQuerySchema = z.object({
  companyId: z.string().uuid(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const webchatMessagesQuerySchema = z.object({
  companyId: z.string().uuid(),
  conversationId: z.string().uuid(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const webchatSendSchema = z.object({
  companyId: z.string().uuid(),
  channelBindingId: z.string().uuid(),
  conversationId: z.string().uuid().optional(),
  text: z.string().min(1).max(4000),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type TelegramConnectLinkInput = z.infer<typeof telegramConnectLinkSchema>;
export type UpsertScheduleInput = z.infer<typeof upsertScheduleSchema>;
export type ManualInvokeInput = z.infer<typeof manualInvokeSchema>;
export type DebugNotifyNowInput = z.infer<typeof debugNotifyNowSchema>;
