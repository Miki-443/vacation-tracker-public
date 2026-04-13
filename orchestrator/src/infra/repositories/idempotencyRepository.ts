import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

type ReserveIdempotencyInput = {
  provider: "webchat" | "telegram" | "slack" | "teams";
  key: string;
  fingerprint: string;
  companyId: string | null;
  runId?: string;
};

export class IdempotencyRepository {
  async reserve(input: ReserveIdempotencyInput): Promise<"reserved" | "duplicate"> {
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      source_provider: input.provider,
      idempotency_key: input.key,
      request_fingerprint: input.fingerprint,
      run_id: input.runId ?? null,
      status: "accepted",
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };

    const { error } = await supabaseAdmin.from("idempotency_keys").insert(payload);
    if (!error) {
      return "reserved";
    }

    if (error.code === "23505") {
      return "duplicate";
    }

    throw error;
  }
}

