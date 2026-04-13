import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

type EnsureConversationInput = {
  companyId: string;
  channelBindingId: string;
  externalThreadId: string;
};

export class ConversationsRepository {
  async ensureConversation(input: EnsureConversationInput): Promise<{ id: string }> {
    const { data: existing, error: selectError } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("channel_binding_id", input.channelBindingId)
      .eq("external_thread_id", input.externalThreadId)
      .maybeSingle();
    if (selectError) {
      throw selectError;
    }
    if (existing?.id) {
      return { id: existing.id as string };
    }

    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      channel_binding_id: input.channelBindingId,
      external_thread_id: input.externalThreadId,
    };
    const { data, error } = await supabaseAdmin.from("conversations").insert(payload).select("id").single();
    if (error) {
      if (error.code === "23505") {
        const { data: raceWinner, error: raceError } = await supabaseAdmin
          .from("conversations")
          .select("id")
          .eq("channel_binding_id", input.channelBindingId)
          .eq("external_thread_id", input.externalThreadId)
          .single();
        if (raceError) {
          throw raceError;
        }
        if (!raceWinner?.id) {
          throw new Error("Unable to resolve conversation after uniqueness race.");
        }
        return { id: raceWinner.id as string };
      }
      throw error;
    }
    return { id: data.id as string };
  }

  async listForCompany(companyId: string, limit: number): Promise<Array<Record<string, unknown>>> {
    const { data, error } = await supabaseAdmin
      .from("conversations")
      .select("id, company_id, channel_binding_id, external_thread_id, topic, metadata, created_at, updated_at")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (error) {
      throw error;
    }
    return (data as Array<Record<string, unknown>> | null) ?? [];
  }
}
