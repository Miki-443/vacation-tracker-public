import { env } from "../config/env.js";

type LlmCallInput = {
  systemPrompt: string;
  userPrompt: string;
};

type LlmCallResult = {
  ok: boolean;
  content?: string;
  model?: string;
  usedFallback?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  error?: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

const extractContent = (payload: ChatCompletionResponse): string | null => {
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    const text = content
      .map((entry) => (typeof entry.text === "string" ? entry.text : ""))
      .join("")
      .trim();
    return text.length > 0 ? text : null;
  }
  return null;
};

export class AssistantLlmGatewayService {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly apiKey: string | null;

  constructor() {
    this.baseUrl = env.OPENROUTER_BASE_URL.replace(/\/+$/, "");
    this.timeoutMs = env.ORCHESTRATOR_AI_TIMEOUT_MS;
    this.apiKey = env.OPENROUTER_API_KEY ?? env.OPENROUTER_API ?? null;
  }

  async call(input: LlmCallInput): Promise<LlmCallResult> {
    if (!this.apiKey) {
      return {
        ok: false,
        error: "OPENROUTER_API_KEY (or OPENROUTER_API) is not configured.",
      };
    }

    const primary = await this.callModel(env.OPENROUTER_MODEL_PRIMARY, input);
    if (primary.ok) {
      return primary;
    }

    const fallbackModel = env.OPENROUTER_MODEL_FALLBACK;
    if (!fallbackModel || fallbackModel === env.OPENROUTER_MODEL_PRIMARY) {
      return primary;
    }

    const fallback = await this.callModel(fallbackModel, input, true);
    if (fallback.ok) {
      return fallback;
    }

    return {
      ok: false,
      error: fallback.error ?? primary.error ?? "LLM request failed.",
    };
  }

  private async callModel(model: string, input: LlmCallInput, usedFallback = false): Promise<LlmCallResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          messages: [
            {
              role: "system",
              content: input.systemPrompt,
            },
            {
              role: "user",
              content: input.userPrompt,
            },
          ],
        }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as ChatCompletionResponse & { error?: { message?: string } };
      if (!response.ok) {
        return {
          ok: false,
          model,
          usedFallback,
          error: payload.error?.message ?? `LLM HTTP ${response.status}`,
        };
      }

      const content = extractContent(payload);
      if (!content) {
        return {
          ok: false,
          model,
          usedFallback,
          error: "LLM returned empty content.",
        };
      }

      return {
        ok: true,
        content,
        model,
        usedFallback,
        promptTokens: Number(payload.usage?.prompt_tokens ?? 0),
        completionTokens: Number(payload.usage?.completion_tokens ?? 0),
      };
    } catch (error) {
      return {
        ok: false,
        model,
        usedFallback,
        error: error instanceof Error ? error.message : "LLM request failed.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
