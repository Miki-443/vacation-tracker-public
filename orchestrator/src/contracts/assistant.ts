import { z } from "zod";

export const assistantOperationTypeSchema = z.enum([
  "days_off_set_status",
  "days_off_clear_status",
  "employee_set_birthday",
  "employee_clear_birthday",
  "employee_set_first_day",
  "employee_clear_first_day",
]);

export type AssistantOperationType = z.infer<typeof assistantOperationTypeSchema>;

const optionalStringSchema = (maxLength = 4000) =>
  z.preprocess((value) => {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (typeof value !== "string") {
      return value;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }, z.string().max(maxLength).optional());

const normalizedStringArraySchema = z.preprocess((value) => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry) => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}, z.array(z.string().min(1)));

const optionalConfidenceSchema = z.preprocess((value) => {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  }
  return value;
}, z.number().min(0).max(1).default(1));

export const assistantTargetSelectorSchema = z.object({
  employeeNames: normalizedStringArraySchema.default([]),
  tagTypeName: optionalStringSchema(256),
  tagName: optionalStringSchema(256),
});

export const assistantDateRefSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("single"),
    date: z.string().min(1),
  }),
  z.object({
    kind: z.literal("range"),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
  }),
  z.object({
    kind: z.literal("this_week"),
  }),
]);

export const assistantPlannedOperationSchema = z.object({
  type: assistantOperationTypeSchema,
  selector: z.preprocess((value) => (value === null ? undefined : value), assistantTargetSelectorSchema.optional()),
  dateRef: z.preprocess((value) => (value === null ? undefined : value), assistantDateRefSchema.optional()),
  statusName: optionalStringSchema(256),
  markerDate: optionalStringSchema(64),
  confidence: optionalConfidenceSchema,
});

export const assistantPlanSchema = z.object({
  intent: z.enum(["execute", "clarify", "reject"]).default("execute"),
  responseLanguage: z.preprocess((value) => {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (typeof value !== "string") {
      return value;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }, z.string().min(2).max(16).optional()),
  clarificationQuestion: optionalStringSchema(4000),
  rejectionReason: optionalStringSchema(4000),
  operations: z.preprocess((value) => (Array.isArray(value) ? value : []), z.array(assistantPlannedOperationSchema)).default([]),
});

export type AssistantPlan = z.infer<typeof assistantPlanSchema>;
export type AssistantPlannedOperation = z.infer<typeof assistantPlannedOperationSchema>;

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const assistantResolvedOperationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("days_off_set_status"),
    employeeIds: z.array(z.string().uuid()).min(1),
    dates: z.array(isoDateSchema).min(1),
    statusId: z.string().uuid(),
    confidence: z.number().min(0).max(1).default(1),
  }),
  z.object({
    type: z.literal("days_off_clear_status"),
    employeeIds: z.array(z.string().uuid()).min(1),
    dates: z.array(isoDateSchema).min(1),
    confidence: z.number().min(0).max(1).default(1),
  }),
  z.object({
    type: z.literal("employee_set_birthday"),
    employeeIds: z.array(z.string().uuid()).min(1),
    date: isoDateSchema,
    confidence: z.number().min(0).max(1).default(1),
  }),
  z.object({
    type: z.literal("employee_clear_birthday"),
    employeeIds: z.array(z.string().uuid()).min(1),
    confidence: z.number().min(0).max(1).default(1),
  }),
  z.object({
    type: z.literal("employee_set_first_day"),
    employeeIds: z.array(z.string().uuid()).min(1),
    date: isoDateSchema,
    confidence: z.number().min(0).max(1).default(1),
  }),
  z.object({
    type: z.literal("employee_clear_first_day"),
    employeeIds: z.array(z.string().uuid()).min(1),
    confidence: z.number().min(0).max(1).default(1),
  }),
]);

export type AssistantResolvedOperation = z.infer<typeof assistantResolvedOperationSchema>;

export const assistantPendingActionPayloadSchema = z.object({
  companyId: z.string().uuid(),
  runId: z.string().uuid(),
  conversationId: z.string().uuid(),
  responseLanguage: z.string().min(2).max(16).default("en"),
  operations: z.array(assistantResolvedOperationSchema).min(1),
  sqlStatements: z.array(z.string().min(1)).min(1),
});

export type AssistantPendingActionPayload = z.infer<typeof assistantPendingActionPayloadSchema>;

export const assistantConfirmDecisionSchema = z.enum(["yes", "no", "unknown"]);
export type AssistantConfirmDecision = z.infer<typeof assistantConfirmDecisionSchema>;

export type AssistantPlanResult =
  | {
      kind: "clarify";
      responseLanguage: string;
      message: string;
    }
  | {
      kind: "reject";
      responseLanguage: string;
      message: string;
    }
  | {
      kind: "execute";
      responseLanguage: string;
      operations: AssistantResolvedOperation[];
      requiresConfirmation: boolean;
      lowConfidence: boolean;
    };
