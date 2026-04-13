import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import { getMonthBucket } from "./assistantTime.js";

type QuotaUsage = {
  monthBucket: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export class AssistantQuotaService {
  async getUsage(companyId: string, timezone: string, now = new Date()): Promise<QuotaUsage> {
    const monthBucket = getMonthBucket(now, timezone);
    const { data, error } = await supabaseAdmin
      .from("assistant_usage_monthly")
      .select("prompt_tokens, completion_tokens")
      .eq("company_id", companyId)
      .eq("month_bucket", monthBucket)
      .maybeSingle();
    if (error) {
      throw error;
    }

    const promptTokens = Number(data?.prompt_tokens ?? 0);
    const completionTokens = Number(data?.completion_tokens ?? 0);
    return {
      monthBucket,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    };
  }

  async canUse(companyId: string, timezone: string, tokenLimit: number): Promise<{ allowed: boolean; usage: QuotaUsage }> {
    const usage = await this.getUsage(companyId, timezone);
    return {
      allowed: usage.totalTokens < tokenLimit,
      usage,
    };
  }

  async registerUsage(
    companyId: string,
    timezone: string,
    promptTokens: number,
    completionTokens: number,
    now = new Date(),
  ): Promise<QuotaUsage> {
    const monthBucket = getMonthBucket(now, timezone);
    const { data: existing, error: selectError } = await supabaseAdmin
      .from("assistant_usage_monthly")
      .select("prompt_tokens, completion_tokens")
      .eq("company_id", companyId)
      .eq("month_bucket", monthBucket)
      .maybeSingle();
    if (selectError) {
      throw selectError;
    }

    const nextPrompt = Number(existing?.prompt_tokens ?? 0) + Math.max(0, Math.floor(promptTokens));
    const nextCompletion = Number(existing?.completion_tokens ?? 0) + Math.max(0, Math.floor(completionTokens));

    const { error: upsertError } = await supabaseAdmin.from("assistant_usage_monthly").upsert(
      {
        company_id: companyId,
        month_bucket: monthBucket,
        prompt_tokens: nextPrompt,
        completion_tokens: nextCompletion,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id,month_bucket" },
    );
    if (upsertError) {
      throw upsertError;
    }

    return {
      monthBucket,
      promptTokens: nextPrompt,
      completionTokens: nextCompletion,
      totalTokens: nextPrompt + nextCompletion,
    };
  }
}
