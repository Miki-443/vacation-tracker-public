import { createHash, randomBytes, randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

const toSha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export type ApiClientRecord = {
  id: string;
  company_id: string;
  name: string;
  scopes: string[];
  created_at: string;
  updated_at: string;
};

export type ApiTokenRecord = {
  id: string;
  company_id: string;
  api_client_id: string;
  label: string;
  token_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

export class ApiTokensRepository {
  async listClients(companyId: string): Promise<ApiClientRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("api_clients")
      .select("id, company_id, name, scopes, created_at, updated_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as ApiClientRecord[] | null) ?? [];
  }

  async createClient(input: {
    companyId: string;
    name: string;
    scopes: string[];
    actorId: string;
  }): Promise<ApiClientRecord> {
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      name: input.name,
      scopes: input.scopes,
      created_by: input.actorId,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabaseAdmin
      .from("api_clients")
      .insert(payload)
      .select("id, company_id, name, scopes, created_at, updated_at")
      .single();
    if (error) {
      throw error;
    }
    return data as ApiClientRecord;
  }

  async listTokens(companyId: string): Promise<ApiTokenRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("api_tokens")
      .select("id, company_id, api_client_id, label, token_prefix, scopes, last_used_at, revoked_at, created_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });
    if (error) {
      throw error;
    }
    return (data as ApiTokenRecord[] | null) ?? [];
  }

  async createToken(input: {
    companyId: string;
    apiClientId: string;
    label: string;
    scopes: string[];
    actorId: string;
  }): Promise<{ record: ApiTokenRecord; plaintext: string }> {
    const plaintext = `vt_${randomBytes(24).toString("base64url")}`;
    const tokenHash = toSha256(plaintext);
    const tokenPrefix = plaintext.slice(0, 10);
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      api_client_id: input.apiClientId,
      label: input.label,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      scopes: input.scopes,
      created_by: input.actorId,
    };
    const { data, error } = await supabaseAdmin
      .from("api_tokens")
      .insert(payload)
      .select("id, company_id, api_client_id, label, token_prefix, scopes, last_used_at, revoked_at, created_at")
      .single();
    if (error) {
      throw error;
    }
    return {
      record: data as ApiTokenRecord,
      plaintext,
    };
  }

  async revokeToken(companyId: string, tokenId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("api_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("company_id", companyId)
      .eq("id", tokenId);
    if (error) {
      throw error;
    }
  }
}
