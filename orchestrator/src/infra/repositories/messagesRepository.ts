import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

type CreateMessageInput = {
  companyId: string;
  conversationId: string;
  channelBindingId: string;
  direction: "inbound" | "outbound" | "system";
  externalMessageId?: string;
  actorId?: string;
  actorName?: string;
  body: string;
  rawPayload?: Record<string, unknown>;
  correlationId: string;
};

export class MessagesRepository {
  async createMessage(input: CreateMessageInput): Promise<{ id: string }> {
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      conversation_id: input.conversationId,
      channel_binding_id: input.channelBindingId,
      direction: input.direction,
      external_message_id: input.externalMessageId ?? null,
      actor_id: input.actorId ?? null,
      actor_name: input.actorName ?? null,
      body: input.body,
      raw_payload: input.rawPayload ?? null,
      correlation_id: input.correlationId,
    };

    const { data, error } = await supabaseAdmin.from("messages").insert(payload).select("id").single();
    if (error) {
      throw error;
    }
    return { id: data.id as string };
  }

  async listConversationMessages(companyId: string, conversationId: string, limit: number): Promise<Array<Record<string, unknown>>> {
    const { data, error } = await supabaseAdmin
      .from("messages")
      .select("id, conversation_id, channel_binding_id, direction, external_message_id, actor_id, actor_name, body, created_at")
      .eq("company_id", companyId)
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) {
      throw error;
    }
    return (data as Array<Record<string, unknown>> | null) ?? [];
  }
}
