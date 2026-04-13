import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

export class DeliveryJobsRepository {
  async create(input: {
    companyId: string;
    runId: string | null;
    channelBindingId: string;
    provider: "webchat" | "telegram" | "slack" | "teams";
    idempotencyKey: string;
    payload: Record<string, unknown>;
  }): Promise<string> {
    const id = randomUUID();
    const { error } = await supabaseAdmin.from("delivery_jobs").insert({
      id,
      company_id: input.companyId,
      run_id: input.runId,
      channel_binding_id: input.channelBindingId,
      provider: input.provider,
      status: "queued",
      idempotency_key: input.idempotencyKey,
      payload: input.payload,
    });
    if (error) {
      throw error;
    }
    return id;
  }

  async markDelivered(id: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("delivery_jobs")
      .update({
        status: "delivered",
        delivered_at: new Date().toISOString(),
        attempt_count: 1,
        last_attempt_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      throw error;
    }
  }

  async markFailed(id: string, message: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("delivery_jobs")
      .update({
        status: "failed",
        error_message: message,
        attempt_count: 1,
        last_attempt_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      throw error;
    }
  }

  async listByRun(runId: string): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabaseAdmin
      .from("delivery_jobs")
      .select("id, status, provider, error_message, attempt_count, last_attempt_at, delivered_at, channel_binding_id, created_at")
      .eq("run_id", runId)
      .order("created_at", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as Record<string, unknown>[] | null) ?? [];
  }
}
