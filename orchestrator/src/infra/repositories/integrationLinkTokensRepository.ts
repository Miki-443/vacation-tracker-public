import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

export type IntegrationLinkAction = "connect_private" | "link_group";

export type IntegrationLinkTokenRecord = {
  id: string;
  provider: "telegram";
  action: IntegrationLinkAction;
  company_id: string;
  requested_by_user_id: string;
  requested_by_tg_user_id: string | null;
  target_chat_id: string | null;
  jti_hash: string;
  expires_at: string;
  consumed_at: string | null;
  status: "pending" | "consumed" | "expired" | "cancelled";
  payload: Record<string, unknown> | null;
};

export class IntegrationLinkTokensRepository {
  async create(input: {
    action: IntegrationLinkAction;
    companyId: string;
    requestedByUserId: string;
    requestedByTelegramUserId?: string | null;
    targetChatId?: string | null;
    jtiHash: string;
    expiresAt: string;
    payload?: Record<string, unknown>;
  }): Promise<IntegrationLinkTokenRecord> {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("integration_link_tokens")
      .insert({
        id: randomUUID(),
        provider: "telegram",
        action: input.action,
        company_id: input.companyId,
        requested_by_user_id: input.requestedByUserId,
        requested_by_tg_user_id: input.requestedByTelegramUserId ?? null,
        target_chat_id: input.targetChatId ?? null,
        jti_hash: input.jtiHash,
        status: "pending",
        expires_at: input.expiresAt,
        payload: input.payload ?? {},
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select(
        "id, provider, action, company_id, requested_by_user_id, requested_by_tg_user_id, target_chat_id, jti_hash, expires_at, consumed_at, status, payload",
      )
      .single();
    if (error) {
      throw error;
    }
    return data as IntegrationLinkTokenRecord;
  }

  async consume(input: {
    action: IntegrationLinkAction;
    jtiHash: string;
    expectedRequestedByTelegramUserId?: string | null;
  }): Promise<IntegrationLinkTokenRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("integration_link_tokens")
      .select(
        "id, provider, action, company_id, requested_by_user_id, requested_by_tg_user_id, target_chat_id, jti_hash, expires_at, consumed_at, status, payload",
      )
      .eq("provider", "telegram")
      .eq("action", input.action)
      .eq("jti_hash", input.jtiHash)
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return null;
    }

    const token = data as IntegrationLinkTokenRecord;
    if (
      input.expectedRequestedByTelegramUserId &&
      token.requested_by_tg_user_id &&
      token.requested_by_tg_user_id !== input.expectedRequestedByTelegramUserId
    ) {
      return null;
    }

    const now = Date.now();
    if (token.status !== "pending" || token.consumed_at !== null || Date.parse(token.expires_at) <= now) {
      if (token.status === "pending" && Date.parse(token.expires_at) <= now) {
        await supabaseAdmin
          .from("integration_link_tokens")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("id", token.id);
      }
      return null;
    }

    const consumedAt = new Date().toISOString();
    const { data: updated, error: updateError } = await supabaseAdmin
      .from("integration_link_tokens")
      .update({
        status: "consumed",
        consumed_at: consumedAt,
        updated_at: consumedAt,
      })
      .eq("id", token.id)
      .eq("status", "pending")
      .is("consumed_at", null)
      .select(
        "id, provider, action, company_id, requested_by_user_id, requested_by_tg_user_id, target_chat_id, jti_hash, expires_at, consumed_at, status, payload",
      )
      .maybeSingle();
    if (updateError) {
      throw updateError;
    }
    return (updated as IntegrationLinkTokenRecord | null) ?? null;
  }
}
