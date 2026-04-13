import { randomUUID } from "node:crypto";

import { decryptSecret, encryptSecret } from "../../security/secretsCipher.js";
import { secretDecryptFailTotal } from "../../telemetry/metrics.js";
import { supabaseAdmin } from "../supabaseAdmin.js";

export type IntegrationProvider = "telegram" | "slack";

type SecretKind = "bot_token";

export class IntegrationSecretsRepository {
  async upsertSecret(input: {
    companyId: string;
    provider: IntegrationProvider;
    channelBindingId: string;
    secretKind: SecretKind;
    plaintext: string;
    actorId: string;
  }): Promise<void> {
    const encrypted = encryptSecret(input.plaintext);
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      provider: input.provider,
      channel_binding_id: input.channelBindingId,
      secret_kind: input.secretKind,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      auth_tag: encrypted.authTag,
      key_version: encrypted.keyVersion,
      rotated_at: new Date().toISOString(),
      created_by: input.actorId,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabaseAdmin
      .from("integration_secrets")
      .upsert(payload, { onConflict: "company_id,provider,channel_binding_id,secret_kind" });
    if (error) {
      throw error;
    }
  }

  async getSecret(input: {
    companyId: string;
    provider: IntegrationProvider;
    channelBindingId: string;
    secretKind: SecretKind;
  }): Promise<string | null> {
    const { data, error } = await supabaseAdmin
      .from("integration_secrets")
      .select("ciphertext, iv, auth_tag")
      .eq("company_id", input.companyId)
      .eq("provider", input.provider)
      .eq("channel_binding_id", input.channelBindingId)
      .eq("secret_kind", input.secretKind)
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return null;
    }
    try {
      return decryptSecret({
        ciphertext: String(data.ciphertext),
        iv: String(data.iv),
        authTag: String(data.auth_tag),
      });
    } catch (error) {
      secretDecryptFailTotal.inc();
      throw error;
    }
  }

  async hasProviderSecret(companyId: string, provider: IntegrationProvider): Promise<boolean> {
    const { data, error } = await supabaseAdmin
      .from("integration_secrets")
      .select("id")
      .eq("company_id", companyId)
      .eq("provider", provider)
      .limit(1);
    if (error) {
      throw error;
    }
    return (data?.length ?? 0) > 0;
  }

  async removeByBinding(companyId: string, provider: IntegrationProvider, channelBindingId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("integration_secrets")
      .delete()
      .eq("company_id", companyId)
      .eq("provider", provider)
      .eq("channel_binding_id", channelBindingId);
    if (error) {
      throw error;
    }
  }
}
