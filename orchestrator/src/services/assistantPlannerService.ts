import { assistantPlanSchema, type AssistantPlan } from "../contracts/assistant.js";
import { AssistantLlmGatewayService } from "./assistantLlmGatewayService.js";
import { detectLanguage } from "./assistantText.js";

type PlannerContext = {
  messageText: string;
  provider: "telegram" | "slack";
  timezone: string;
  employeeNames: string[];
  statusNames: string[];
  tagTypeNames: string[];
  tagNames: string[];
  conversationTurns?: Array<{
    role: "user" | "assistant";
    text: string;
    ts?: string;
  }>;
};

type PlannerResult = {
  ok: boolean;
  plan?: AssistantPlan;
  language: string;
  model?: string;
  usedFallback?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  error?: string;
};

const extractJsonObject = (value: string): string | null => {
  const fenced = value.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstCurly = value.indexOf("{");
  const lastCurly = value.lastIndexOf("}");
  if (firstCurly >= 0 && lastCurly > firstCurly) {
    return value.slice(firstCurly, lastCurly + 1);
  }
  return null;
};

export class AssistantPlannerService {
  constructor(private readonly llmGatewayService: AssistantLlmGatewayService) {}

  async plan(context: PlannerContext): Promise<PlannerResult> {
    const defaultLanguage = detectLanguage(context.messageText);

    const systemPrompt = [
      "You are a strict command planner for a vacation tracker assistant.",
      "Output only JSON.",
      "Do not output SQL.",
      "Supported operation types:",
      "days_off_set_status, days_off_clear_status, employee_set_birthday, employee_clear_birthday, employee_set_first_day, employee_clear_first_day.",
      "If command is unclear, set intent=clarify and provide clarificationQuestion.",
      "If unsupported, set intent=reject and provide rejectionReason.",
      "For date periods, use dateRef.kind: single | range | this_week.",
      "If no year was provided by user, keep month/day string in date fields if unsure.",
      "Use conversationTurns as context for follow-up messages and carry forward already-provided details.",
      "Do not ask repeated clarification questions for details that are already present in conversationTurns.",
    ].join("\n");

    const userPrompt = JSON.stringify(
      {
        request: context.messageText,
        provider: context.provider,
        timezone: context.timezone,
        knownContext: {
          employees: context.employeeNames,
          statuses: context.statusNames,
          tagTypes: context.tagTypeNames,
          tags: context.tagNames,
        },
        conversationTurns: context.conversationTurns ?? [],
        outputSchema: {
          intent: "execute|clarify|reject",
          responseLanguage: "ISO-like short code, e.g. en/ru",
          clarificationQuestion: "string when intent=clarify",
          rejectionReason: "string when intent=reject",
          operations: [
            {
              type: "operation type",
              selector: {
                employeeNames: ["names as user wrote"],
                tagTypeName: "optional",
                tagName: "optional",
              },
              dateRef: {
                kind: "single|range|this_week",
                date: "for single",
                startDate: "for range",
                endDate: "for range",
              },
              statusName: "for days_off_set_status",
              markerDate: "for employee_set_birthday/employee_set_first_day",
              confidence: 0.0,
            },
          ],
        },
      },
      null,
      2,
    );

    const llmResult = await this.llmGatewayService.call({
      systemPrompt,
      userPrompt,
    });

    if (!llmResult.ok || !llmResult.content) {
      return {
        ok: false,
        language: defaultLanguage,
        model: llmResult.model,
        usedFallback: llmResult.usedFallback,
        promptTokens: llmResult.promptTokens,
        completionTokens: llmResult.completionTokens,
        error: llmResult.error ?? "Planner model request failed.",
      };
    }

    const jsonText = extractJsonObject(llmResult.content);
    if (!jsonText) {
      return {
        ok: false,
        language: defaultLanguage,
        model: llmResult.model,
        usedFallback: llmResult.usedFallback,
        promptTokens: llmResult.promptTokens,
        completionTokens: llmResult.completionTokens,
        error: "Planner returned non-JSON response.",
      };
    }

    try {
      const parsed = JSON.parse(jsonText) as unknown;
      const plan = assistantPlanSchema.parse(parsed);
      return {
        ok: true,
        plan,
        language: plan.responseLanguage ?? defaultLanguage,
        model: llmResult.model,
        usedFallback: llmResult.usedFallback,
        promptTokens: llmResult.promptTokens,
        completionTokens: llmResult.completionTokens,
      };
    } catch (error) {
      return {
        ok: false,
        language: defaultLanguage,
        model: llmResult.model,
        usedFallback: llmResult.usedFallback,
        promptTokens: llmResult.promptTokens,
        completionTokens: llmResult.completionTokens,
        error: error instanceof Error ? error.message : "Planner response parse failed.",
      };
    }
  }
}
