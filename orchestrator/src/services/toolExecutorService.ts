import { readDataRequestSchema, writeDataRequestSchema, deleteDataRequestSchema, deleteDataConfirmRequestSchema, type ToolCallResult } from "../contracts/tools.js";
import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import { PendingActionsRepository } from "../infra/repositories/pendingActionsRepository.js";
import { ToolAuditRepository } from "../infra/repositories/toolAuditRepository.js";
import { toolCallsTotal } from "../telemetry/metrics.js";

const ALLOWED_COMPANY_SCOPED_TABLES = new Set([
  "employees",
  "statuses",
  "days_off",
  "tag_types",
  "tags",
  "employee_tags",
  "channel_bindings",
  "bot_profiles",
  "bot_schedules",
  "conversations",
  "messages",
  "agent_runs",
  "agent_run_steps",
  "pending_actions",
  "tool_audit_logs",
  "delivery_jobs",
  "idempotency_keys",
]);

type ToolActorContext = {
  actorId: string;
  runId?: string | null;
};

export class ToolExecutorService {
  constructor(
    private readonly pendingActionsRepository: PendingActionsRepository,
    private readonly toolAuditRepository: ToolAuditRepository,
  ) {}

  async readData(rawPayload: unknown, actor: ToolActorContext): Promise<ToolCallResult> {
    const payload = readDataRequestSchema.parse(rawPayload);
    this.assertAllowedTable(payload.table);

    try {
      let query = supabaseAdmin.from(payload.table).select("*").eq("company_id", payload.companyId).limit(payload.limit);
      Object.entries(payload.filters).forEach(([key, value]) => {
        query = query.eq(key, value);
      });
      const { data, error } = await query;
      if (error) {
        throw error;
      }

      await this.toolAuditRepository.insert({
        companyId: payload.companyId,
        runId: actor.runId ?? null,
        toolName: "assistant.read_data",
        action: "read",
        actorId: actor.actorId,
        targetTable: payload.table,
        requestPayload: payload,
        responsePayload: data,
        success: true,
      });
      toolCallsTotal.inc({ tool: "assistant.read_data", outcome: "ok" });
      return { ok: true, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : "read_data failed";
      toolCallsTotal.inc({ tool: "assistant.read_data", outcome: "error" });
      await this.toolAuditRepository.insert({
        companyId: payload.companyId,
        runId: actor.runId ?? null,
        toolName: "assistant.read_data",
        action: "read",
        actorId: actor.actorId,
        targetTable: payload.table,
        requestPayload: payload,
        success: false,
        errorMessage: message,
      });
      return { ok: false, error: message };
    }
  }

  async writeData(rawPayload: unknown, actor: ToolActorContext): Promise<ToolCallResult> {
    const payload = writeDataRequestSchema.parse(rawPayload);
    this.assertAllowedTable(payload.table);
    const normalizedPayload = { ...payload.payload, company_id: payload.companyId };

    try {
      const builder = supabaseAdmin.from(payload.table);
      const response = payload.upsert
        ? await builder.upsert(normalizedPayload as never).select("*")
        : await builder.insert(normalizedPayload as never).select("*");
      if (response.error) {
        throw response.error;
      }

      await this.toolAuditRepository.insert({
        companyId: payload.companyId,
        runId: actor.runId ?? null,
        toolName: "assistant.write_data",
        action: "write",
        actorId: actor.actorId,
        targetTable: payload.table,
        requestPayload: payload,
        responsePayload: response.data,
        success: true,
      });
      toolCallsTotal.inc({ tool: "assistant.write_data", outcome: "ok" });
      return { ok: true, data: response.data };
    } catch (error) {
      const message = error instanceof Error ? error.message : "write_data failed";
      toolCallsTotal.inc({ tool: "assistant.write_data", outcome: "error" });
      await this.toolAuditRepository.insert({
        companyId: payload.companyId,
        runId: actor.runId ?? null,
        toolName: "assistant.write_data",
        action: "write",
        actorId: actor.actorId,
        targetTable: payload.table,
        requestPayload: payload,
        success: false,
        errorMessage: message,
      });
      return { ok: false, error: message };
    }
  }

  async deleteDataRequest(rawPayload: unknown): Promise<ToolCallResult> {
    const payload = deleteDataRequestSchema.parse(rawPayload);
    this.assertAllowedTable(payload.table);

    try {
      const pending = await this.pendingActionsRepository.createPendingAction({
        companyId: payload.companyId,
        runId: payload.runId ?? null,
        conversationId: null,
        actorId: payload.actorId,
        actionType: "delete",
        payload: {
          table: payload.table,
          filters: payload.filters,
          companyId: payload.companyId,
          reason: payload.reason ?? null,
        },
      });

      await this.toolAuditRepository.insert({
        companyId: payload.companyId,
        runId: payload.runId ?? null,
        pendingActionId: pending.id,
        toolName: "assistant.delete_data_request",
        action: "delete_request",
        actorId: payload.actorId,
        targetTable: payload.table,
        requestPayload: payload,
        responsePayload: pending,
        success: true,
      });
      toolCallsTotal.inc({ tool: "assistant.delete_data_request", outcome: "ok" });

      return {
        ok: true,
        data: {
          pendingActionId: pending.id,
          confirmationToken: pending.confirmationToken,
          expiresAt: pending.expiresAt,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "delete_data_request failed";
      toolCallsTotal.inc({ tool: "assistant.delete_data_request", outcome: "error" });
      return { ok: false, error: message };
    }
  }

  async deleteDataConfirm(rawPayload: unknown): Promise<ToolCallResult> {
    const payload = deleteDataConfirmRequestSchema.parse(rawPayload);
    try {
      const pending = await this.pendingActionsRepository.getById(payload.pendingActionId);
      if (!pending) {
        return { ok: false, error: "Pending action not found." };
      }
      if (pending.status !== "pending") {
        return { ok: false, error: `Pending action is '${pending.status}', expected 'pending'.` };
      }

      const actionPayload = pending.action_payload as { companyId: string; table: string; filters: Record<string, string> };
      this.assertAllowedTable(actionPayload.table);

      await this.pendingActionsRepository.setStatus(payload.pendingActionId, "confirmed", payload.actorId);

      let query = supabaseAdmin
        .from(actionPayload.table)
        .delete()
        .eq("company_id", actionPayload.companyId);
      Object.entries(actionPayload.filters).forEach(([key, value]) => {
        query = query.eq(key, value);
      });
      const { data, error } = await query.select("*");
      if (error) {
        await this.pendingActionsRepository.setStatus(payload.pendingActionId, "failed");
        throw error;
      }

      await this.pendingActionsRepository.setStatus(payload.pendingActionId, "executed");
      await this.toolAuditRepository.insert({
        companyId: actionPayload.companyId,
        runId: (pending.run_id as string | null) ?? null,
        pendingActionId: payload.pendingActionId,
        toolName: "assistant.delete_data_confirm",
        action: "delete_confirm",
        actorId: payload.actorId,
        targetTable: actionPayload.table,
        requestPayload: payload,
        responsePayload: data,
        success: true,
      });
      toolCallsTotal.inc({ tool: "assistant.delete_data_confirm", outcome: "ok" });
      return { ok: true, data };
    } catch (error) {
      const message = error instanceof Error ? error.message : "delete_data_confirm failed";
      toolCallsTotal.inc({ tool: "assistant.delete_data_confirm", outcome: "error" });
      return { ok: false, error: message };
    }
  }

  private assertAllowedTable(table: string) {
    if (!ALLOWED_COMPANY_SCOPED_TABLES.has(table)) {
      throw new Error(`Table '${table}' is not allowed for tool access.`);
    }
  }
}

