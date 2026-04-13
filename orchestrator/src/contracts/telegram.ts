import { z } from "zod";

const telegramUserSchema = z
  .object({
    id: z.number().int(),
    is_bot: z.boolean().optional(),
    username: z.string().optional(),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
  })
  .passthrough();

const telegramChatSchema = z
  .object({
    id: z.number().int(),
    type: z.enum(["private", "group", "supergroup", "channel"]),
    title: z.string().optional(),
    username: z.string().optional(),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
  })
  .passthrough();

const telegramEntitySchema = z
  .object({
    type: z.string(),
    offset: z.number().int(),
    length: z.number().int(),
  })
  .passthrough();

const telegramMessageSchema = z
  .object({
    message_id: z.number().int(),
    date: z.number().int(),
    text: z.string().optional(),
    from: telegramUserSchema.optional(),
    chat: telegramChatSchema,
    entities: z.array(telegramEntitySchema).optional(),
    reply_to_message: z
      .object({
        message_id: z.number().int().optional(),
        from: telegramUserSchema.optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const telegramUpdateSchema = z
  .object({
    update_id: z.number().int(),
    message: telegramMessageSchema.optional(),
    edited_message: telegramMessageSchema.optional(),
  })
  .passthrough();

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>;
export type TelegramMessage = z.infer<typeof telegramMessageSchema>;

export const parseTelegramUpdate = (payload: unknown): TelegramUpdate =>
  telegramUpdateSchema.parse(payload);

export const isTelegramUpdatePayload = (payload: unknown): payload is TelegramUpdate =>
  telegramUpdateSchema.safeParse(payload).success;
