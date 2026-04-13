import type { AssistantResolvedOperation } from "../contracts/assistant.js";
import { supabaseAdmin } from "../infra/supabaseAdmin.js";

export class AssistantExecutionService {
  async execute(companyId: string, operations: AssistantResolvedOperation[]): Promise<{
    ok: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }> {
    const { data, error } = await supabaseAdmin.rpc("assistant_apply_operations", {
      p_company_id: companyId,
      p_operations: operations as unknown,
    });

    if (error) {
      return {
        ok: false,
        error: error.message,
      };
    }

    return {
      ok: true,
      result: (data as Record<string, unknown> | null) ?? {},
    };
  }
}
