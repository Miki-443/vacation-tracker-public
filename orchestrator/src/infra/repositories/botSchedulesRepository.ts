import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

export type BotScheduleRecord = {
  id: string;
  company_id: string;
  channel_binding_id: string;
  profile_id: string | null;
  name: string;
  cron_expr: string;
  timezone: string;
  next_run_at: string | null;
  is_active: boolean;
  payload: Record<string, unknown>;
  last_run_at: string | null;
};

export class BotSchedulesRepository {
  async listByCompany(companyId: string): Promise<BotScheduleRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("bot_schedules")
      .select("id, company_id, channel_binding_id, profile_id, name, cron_expr, timezone, next_run_at, is_active, payload, last_run_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as BotScheduleRecord[] | null) ?? [];
  }

  async getById(id: string): Promise<BotScheduleRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("bot_schedules")
      .select("id, company_id, channel_binding_id, profile_id, name, cron_expr, timezone, next_run_at, is_active, payload, last_run_at")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return (data as BotScheduleRecord | null) ?? null;
  }

  async upsert(input: {
    id?: string;
    companyId: string;
    channelBindingId: string;
    profileId: string | null;
    name: string;
    cronExpr: string;
    timezone: string;
    isActive: boolean;
    payload: Record<string, unknown>;
    nextRunAt: string | null;
  }): Promise<BotScheduleRecord> {
    const payload = {
      id: input.id ?? randomUUID(),
      company_id: input.companyId,
      channel_binding_id: input.channelBindingId,
      profile_id: input.profileId,
      name: input.name,
      cron_expr: input.cronExpr,
      timezone: input.timezone,
      is_active: input.isActive,
      payload: input.payload,
      next_run_at: input.nextRunAt,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("bot_schedules")
      .upsert(payload)
      .select("id, company_id, channel_binding_id, profile_id, name, cron_expr, timezone, next_run_at, is_active, payload, last_run_at")
      .single();
    if (error) {
      throw error;
    }
    return data as BotScheduleRecord;
  }

  async delete(companyId: string, id: string): Promise<void> {
    const { error } = await supabaseAdmin.from("bot_schedules").delete().eq("company_id", companyId).eq("id", id);
    if (error) {
      throw error;
    }
  }

  async setActive(companyId: string, id: string, isActive: boolean, nextRunAt: string | null): Promise<void> {
    const { error } = await supabaseAdmin
      .from("bot_schedules")
      .update({ is_active: isActive, next_run_at: nextRunAt, updated_at: new Date().toISOString() })
      .eq("company_id", companyId)
      .eq("id", id);
    if (error) {
      throw error;
    }
  }

  async listDue(nowIso: string, limit: number): Promise<BotScheduleRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("bot_schedules")
      .select("id, company_id, channel_binding_id, profile_id, name, cron_expr, timezone, next_run_at, is_active, payload, last_run_at")
      .eq("is_active", true)
      .lte("next_run_at", nowIso)
      .order("next_run_at", { ascending: true })
      .limit(limit);
    if (error) {
      throw error;
    }
    return (data as BotScheduleRecord[] | null) ?? [];
  }

  async markMaterialized(id: string, nowIso: string, nextRunAt: string | null): Promise<void> {
    const { error } = await supabaseAdmin
      .from("bot_schedules")
      .update({ last_run_at: nowIso, next_run_at: nextRunAt, updated_at: nowIso })
      .eq("id", id);
    if (error) {
      throw error;
    }
  }
}
