import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

export type OAuthStateRecord = {
  id: string;
  provider: "slack";
  company_id: string;
  actor_id: string;
  state: string;
  nonce: string;
  status: "pending" | "used" | "expired";
  expires_at: string;
};

export class OAuthStatesRepository {
  async createSlackState(companyId: string, actorId: string): Promise<OAuthStateRecord> {
    const state = randomUUID();
    const payload = {
      id: randomUUID(),
      provider: "slack",
      company_id: companyId,
      actor_id: actorId,
      state,
      nonce: randomUUID(),
      status: "pending",
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };
    const { data, error } = await supabaseAdmin.from("oauth_states").insert(payload).select("*").single();
    if (error) {
      throw error;
    }
    return data as OAuthStateRecord;
  }

  async consumeSlackState(state: string): Promise<OAuthStateRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("oauth_states")
      .select("*")
      .eq("provider", "slack")
      .eq("state", state)
      .eq("status", "pending")
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return null;
    }
    if (new Date(String(data.expires_at)).getTime() < Date.now()) {
      await supabaseAdmin.from("oauth_states").update({ status: "expired" }).eq("id", data.id);
      return null;
    }
    const { error: updateError } = await supabaseAdmin
      .from("oauth_states")
      .update({ status: "used", updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (updateError) {
      throw updateError;
    }
    return data as OAuthStateRecord;
  }
}
