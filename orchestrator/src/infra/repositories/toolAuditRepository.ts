import { randomUUID } from "node:crypto";

import { supabaseAdmin } from "../supabaseAdmin.js";

type ToolAuditInput = {
  companyId: string;
  runId: string | null;
  pendingActionId?: string | null;
  toolName: string;
  action: "read" | "write" | "delete_request" | "delete_confirm";
  actorId: string;
  targetTable?: string | null;
  requestPayload?: unknown;
  responsePayload?: unknown;
  success: boolean;
  errorMessage?: string | null;
};

export class ToolAuditRepository {
  async insert(input: ToolAuditInput): Promise<void> {
    const payload = {
      id: randomUUID(),
      company_id: input.companyId,
      run_id: input.runId,
      pending_action_id: input.pendingActionId ?? null,
      tool_name: input.toolName,
      action: input.action,
      actor_id: input.actorId,
      target_table: input.targetTable ?? null,
      scoped_company_id: input.companyId,
      request_payload: input.requestPayload ?? null,
      response_payload: input.responsePayload ?? null,
      success: input.success,
      error_message: input.errorMessage ?? null,
    };

    const { error } = await supabaseAdmin.from("tool_audit_logs").insert(payload);
    if (error) {
      throw error;
    }
  }
}

