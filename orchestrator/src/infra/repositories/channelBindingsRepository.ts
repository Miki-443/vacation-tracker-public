import { supabaseAdmin } from "../supabaseAdmin.js";

export type ChannelBindingRecord = {
  id: string;
  company_id: string;
  provider: "webchat" | "telegram" | "slack" | "teams";
  external_channel_id: string;
  status: "active" | "paused" | "disabled";
  metadata: Record<string, unknown> | null;
};

export class ChannelBindingsRepository {
  async findByProviderChannel(provider: string, externalChannelId: string): Promise<ChannelBindingRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("provider", provider)
      .eq("external_channel_id", externalChannelId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return (data as ChannelBindingRecord | null) ?? null;
  }

  async findActiveByProviderChannel(provider: string, externalChannelId: string): Promise<ChannelBindingRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("provider", provider)
      .eq("external_channel_id", externalChannelId)
      .eq("status", "active")
      .maybeSingle();

    if (error) {
      throw error;
    }

    return (data as ChannelBindingRecord | null) ?? null;
  }

  async findActiveSlackByTeamId(teamId: string): Promise<ChannelBindingRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("provider", "slack")
      .eq("status", "active")
      .contains("metadata", { teamId })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return (data as ChannelBindingRecord | null) ?? null;
  }

  async findById(id: string): Promise<ChannelBindingRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return (data as ChannelBindingRecord | null) ?? null;
  }

  async listByCompany(companyId: string): Promise<ChannelBindingRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as ChannelBindingRecord[] | null) ?? [];
  }

  async listByCompanyProvider(companyId: string, provider: ChannelBindingRecord["provider"]): Promise<ChannelBindingRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .eq("company_id", companyId)
      .eq("provider", provider)
      .order("created_at", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as ChannelBindingRecord[] | null) ?? [];
  }

  async upsertBinding(input: {
    companyId: string;
    provider: ChannelBindingRecord["provider"];
    externalChannelId: string;
    status?: ChannelBindingRecord["status"];
    metadata?: Record<string, unknown>;
  }): Promise<ChannelBindingRecord> {
    const payload = {
      company_id: input.companyId,
      provider: input.provider,
      external_channel_id: input.externalChannelId,
      status: input.status ?? "active",
      metadata: input.metadata ?? {},
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabaseAdmin
      .from("channel_bindings")
      .upsert(payload, { onConflict: "provider,external_channel_id" })
      .select("id, company_id, provider, external_channel_id, status, metadata")
      .single();
    if (error) {
      throw error;
    }
    return data as ChannelBindingRecord;
  }

  async updateStatus(id: string, status: ChannelBindingRecord["status"]): Promise<void> {
    const { error } = await supabaseAdmin
      .from("channel_bindings")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      throw error;
    }
  }

  async updateMetadata(id: string, metadata: Record<string, unknown>): Promise<void> {
    const { error } = await supabaseAdmin
      .from("channel_bindings")
      .update({ metadata, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      throw error;
    }
  }

  async updateChannel(id: string, externalChannelId: string, metadata?: Record<string, unknown>): Promise<void> {
    const payload: Record<string, unknown> = {
      external_channel_id: externalChannelId,
      updated_at: new Date().toISOString(),
    };
    if (metadata) {
      payload.metadata = metadata;
    }
    const { error } = await supabaseAdmin.from("channel_bindings").update(payload).eq("id", id);
    if (error) {
      throw error;
    }
  }
}
