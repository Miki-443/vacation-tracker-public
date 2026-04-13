import { supabaseAdmin } from "../supabaseAdmin.js";

export type BotProfileRecord = {
  id: string;
  company_id: string;
  channel_binding_id: string;
  mode: "bot" | "assistant" | "hybrid";
  assistant_handle: string;
  bot_enabled: boolean;
  assistant_enabled: boolean;
  settings: Record<string, unknown>;
};

export class BotProfilesRepository {
  async getByCompany(companyId: string): Promise<BotProfileRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("bot_profiles")
      .select("id, company_id, channel_binding_id, mode, assistant_handle, bot_enabled, assistant_enabled, settings")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return (data as BotProfileRecord | null) ?? null;
  }

  async upsertProfile(input: {
    companyId: string;
    channelBindingId: string;
    mode: "bot" | "assistant" | "hybrid";
    assistantHandle: string;
    botEnabled: boolean;
    assistantEnabled: boolean;
    settings?: Record<string, unknown>;
  }): Promise<BotProfileRecord> {
    const payload = {
      company_id: input.companyId,
      channel_binding_id: input.channelBindingId,
      mode: input.mode,
      assistant_handle: input.assistantHandle,
      bot_enabled: input.botEnabled,
      assistant_enabled: input.assistantEnabled,
      settings: input.settings ?? {},
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("bot_profiles")
      .upsert(payload, { onConflict: "channel_binding_id" })
      .select("id, company_id, channel_binding_id, mode, assistant_handle, bot_enabled, assistant_enabled, settings")
      .single();
    if (error) {
      throw error;
    }
    return data as BotProfileRecord;
  }
}
