import { randomUUID } from "node:crypto";

import { env } from "../../config/env.js";
import { supabaseAdmin } from "../supabaseAdmin.js";

type CreatePendingActionInput = {
  companyId: string;
  runId: string | null;
  conversationId: string | null;
  actorId: string;
  actionType: "delete" | "assistant_write";
  payload: Record<string, unknown>;
};

export type PendingActionRow = {
  id: string;
  company_id: string;
  run_id: string | null;
  conversation_id: string | null;
  action_type: "delete" | "assistant_write";
  status: "pending" | "confirmed" | "cancelled" | "executed" | "expired" | "failed";
  requested_by_actor_id: string;
  confirmed_by_actor_id: string | null;
  confirmation_token: string;
  action_payload: Record<string, unknown>;
  expires_at: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
  executed_at: string | null;
};

export class PendingActionsRepository {
  async createPendingAction(input: CreatePendingActionInput): Promise<{ id: string; confirmationToken: string; expiresAt: string }> {
    const expiresAt = new Date(Date.now() + env.ORCHESTRATOR_DELETE_CONFIRM_TTL_MINUTES * 60 * 1000).toISOString();
    const confirmationToken = randomUUID();
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      run_id: input.runId,
      conversation_id: input.conversationId,
      action_type: input.actionType,
      status: "pending",
      requested_by_actor_id: input.actorId,
      action_payload: input.payload,
      confirmation_token: confirmationToken,
      expires_at: expiresAt,
    };
    const { data, error } = await supabaseAdmin
      .from("pending_actions")
      .insert(payload)
      .select("id, confirmation_token, expires_at")
      .single();
    if (error) {
      throw error;
    }
    return {
      id: data.id as string,
      confirmationToken: data.confirmation_token as string,
      expiresAt: data.expires_at as string,
    };
  }

  async setStatus(
    pendingActionId: string,
    status: "confirmed" | "cancelled" | "executed" | "expired" | "failed",
    actorId?: string,
  ): Promise<void> {
    const patch: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (status === "confirmed") {
      patch.confirmed_at = new Date().toISOString();
      patch.confirmed_by_actor_id = actorId ?? null;
    }
    if (status === "executed") {
      patch.executed_at = new Date().toISOString();
    }

    const { error } = await supabaseAdmin.from("pending_actions").update(patch).eq("id", pendingActionId);
    if (error) {
      throw error;
    }
  }

  async getById(pendingActionId: string): Promise<Record<string, unknown> | null> {
    const { data, error } = await supabaseAdmin
      .from("pending_actions")
      .select("*")
      .eq("id", pendingActionId)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data as PendingActionRow | null;
  }

  async findLatestPendingAssistantAction(
    companyId: string,
    conversationId: string,
    requestedByActorId: string,
  ): Promise<PendingActionRow | null> {
    const { data, error } = await supabaseAdmin
      .from("pending_actions")
      .select("*")
      .eq("company_id", companyId)
      .eq("conversation_id", conversationId)
      .eq("requested_by_actor_id", requestedByActorId)
      .eq("action_type", "assistant_write")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data as PendingActionRow | null;
  }

  async findLatestPendingAssistantActionForActor(
    companyId: string,
    requestedByActorId: string,
  ): Promise<PendingActionRow | null> {
    const { data, error } = await supabaseAdmin
      .from("pending_actions")
      .select("*")
      .eq("company_id", companyId)
      .eq("requested_by_actor_id", requestedByActorId)
      .eq("action_type", "assistant_write")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw error;
    }
    return data as PendingActionRow | null;
  }
}
