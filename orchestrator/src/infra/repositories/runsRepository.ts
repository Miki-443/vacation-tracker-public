import { randomUUID } from "node:crypto";

import type { ChannelProvider, EventTriggerType } from "../../contracts/events.js";
import type { RunMode, RunStatus } from "../../contracts/run.js";
import { supabaseAdmin } from "../supabaseAdmin.js";

type CreateRunInput = {
  mode: RunMode;
  triggerType: EventTriggerType;
  status: RunStatus;
  provider: ChannelProvider;
  companyId: string;
  channelBindingId: string;
  conversationId?: string | null;
  correlationId: string;
  sourceEventId?: string | null;
  inputMessageId?: string | null;
};

export class RunsRepository {
  async createRun(input: CreateRunInput): Promise<{ id: string }> {
    const payload = {
      id: randomUUID(),
      mode: input.mode,
      trigger_type: input.triggerType,
      status: input.status,
      source_provider: input.provider,
      company_id: input.companyId,
      channel_binding_id: input.channelBindingId,
      conversation_id: input.conversationId ?? null,
      correlation_id: input.correlationId,
      source_event_id: input.sourceEventId ?? null,
      input_message_id: input.inputMessageId ?? null,
      started_at: null,
      finished_at: null,
    };

    const { data, error } = await supabaseAdmin.from("agent_runs").insert(payload).select("id").single();
    if (error) {
      throw error;
    }

    return { id: data.id as string };
  }

  async updateStatus(
    runId: string,
    status: RunStatus,
    fields?: { errorCode?: string; errorMessage?: string; outputMessageId?: string | null; finished?: boolean },
  ): Promise<void> {
    const updatePayload: Record<string, unknown> = {
      status,
    };

    if (fields?.errorCode !== undefined) {
      updatePayload.error_code = fields.errorCode;
    }
    if (fields?.errorMessage !== undefined) {
      updatePayload.error_message = fields.errorMessage;
    }
    if (fields?.outputMessageId !== undefined) {
      updatePayload.output_message_id = fields.outputMessageId;
    }
    if (fields?.finished) {
      updatePayload.finished_at = new Date().toISOString();
    }
    if (status === "running") {
      updatePayload.started_at = new Date().toISOString();
    }

    const { error } = await supabaseAdmin.from("agent_runs").update(updatePayload).eq("id", runId);
    if (error) {
      throw error;
    }
  }

  async getRun(runId: string): Promise<Record<string, unknown> | null> {
    const { data, error } = await supabaseAdmin
      .from("agent_runs")
      .select(
        "id, mode, trigger_type, status, source_provider, source_event_id, company_id, channel_binding_id, conversation_id, correlation_id, input_message_id, output_message_id, error_code, error_message, started_at, finished_at, created_at",
      )
      .eq("id", runId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data as Record<string, unknown> | null;
  }

  async listSteps(runId: string): Promise<Record<string, unknown>[]> {
    const { data, error } = await supabaseAdmin
      .from("agent_run_steps")
      .select("id, step_index, step_type, tool_name, status, error_message, request_payload, response_payload, created_at")
      .eq("run_id", runId)
      .order("step_index", { ascending: true });
    if (error) {
      throw error;
    }
    return (data as Record<string, unknown>[] | null) ?? [];
  }

  async appendStep(runId: string, input: { companyId: string; stepType: string; toolName?: string; status: string; request?: unknown; response?: unknown; error?: string }): Promise<void> {
    const { data: steps, error: countError } = await supabaseAdmin
      .from("agent_run_steps")
      .select("step_index")
      .eq("run_id", runId)
      .order("step_index", { ascending: false })
      .limit(1);
    if (countError) {
      throw countError;
    }

    const nextIndex = (steps?.[0]?.step_index as number | undefined ?? -1) + 1;
    const payload = {
      id: randomUUID(),
      run_id: runId,
      company_id: input.companyId,
      step_index: nextIndex,
      step_type: input.stepType,
      tool_name: input.toolName ?? null,
      status: input.status,
      request_payload: input.request ?? null,
      response_payload: input.response ?? null,
      error_message: input.error ?? null,
    };
    const { error } = await supabaseAdmin.from("agent_run_steps").insert(payload);
    if (error) {
      throw error;
    }
  }
}
