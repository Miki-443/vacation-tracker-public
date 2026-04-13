import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

export type TelegramIdentityRecord = {
  id: string;
  company_id: string;
  app_user_id: string;
  telegram_user_id: string;
  private_chat_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  linked_at: string;
  revoked_at: string | null;
};

export class TelegramIdentitiesRepository {
  async upsertIdentity(input: {
    companyId: string;
    appUserId: string;
    telegramUserId: string;
    privateChatId: string;
    username?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  }): Promise<TelegramIdentityRecord> {
    const nowIso = new Date().toISOString();
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      app_user_id: input.appUserId,
      telegram_user_id: input.telegramUserId,
      private_chat_id: input.privateChatId,
      username: input.username ?? null,
      first_name: input.firstName ?? null,
      last_name: input.lastName ?? null,
      linked_at: nowIso,
      revoked_at: null,
      updated_at: nowIso,
    };
    const { data, error } = await supabaseAdmin
      .from("telegram_identities")
      .upsert(payload, { onConflict: "company_id,telegram_user_id" })
      .select(
        "id, company_id, app_user_id, telegram_user_id, private_chat_id, username, first_name, last_name, linked_at, revoked_at",
      )
      .single();
    if (error) {
      throw error;
    }
    return data as TelegramIdentityRecord;
  }

  async listActiveByTelegramUserId(telegramUserId: string): Promise<TelegramIdentityRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("telegram_identities")
      .select(
        "id, company_id, app_user_id, telegram_user_id, private_chat_id, username, first_name, last_name, linked_at, revoked_at",
      )
      .eq("telegram_user_id", telegramUserId)
      .is("revoked_at", null)
      .order("linked_at", { ascending: false });
    if (error) {
      throw error;
    }
    return (data as TelegramIdentityRecord[] | null) ?? [];
  }
}
