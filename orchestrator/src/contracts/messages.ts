import { z } from "zod";

import { channelProviderSchema } from "./events.js";

export const outgoingMessageSchema = z.object({
  id: z.string().min(1),
  companyId: z.string().uuid(),
  channelBindingId: z.string().uuid(),
  provider: channelProviderSchema,
  channelId: z.string().min(1),
  conversationId: z.string().uuid().optional(),
  threadId: z.string().optional(),
  body: z.string().min(1),
  format: z.enum(["plain_text", "markdown"]).default("plain_text"),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type OutgoingMessage = z.infer<typeof outgoingMessageSchema>;
