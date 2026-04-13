import {
  type AssistantPlan,
  type AssistantPlanResult,
  type AssistantPlannedOperation,
  type AssistantResolvedOperation,
} from "../contracts/assistant.js";
import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import { dateRangeWeekdays, resolveDateWithoutYear, weekdaysForThisWeek } from "./assistantTime.js";
import { fuzzyScore } from "./assistantText.js";

type EmployeeRow = {
  id: string;
  name: string;
};

type StatusRow = {
  id: string;
  name: string;
  deleted_at: string | null;
};

type TagTypeRow = {
  id: string;
  name: string;
};

type TagRow = {
  id: string;
  tag_type_id: string;
  name: string;
};

type EmployeeTagRow = {
  employee_id: string;
  tag_id: string;
};

export type AssistantCompanyContext = {
  employees: EmployeeRow[];
  statuses: StatusRow[];
  tagTypes: TagTypeRow[];
  tags: TagRow[];
  employeeTags: EmployeeTagRow[];
};

type MatchResult<T> = {
  entry: T | null;
  score: number;
  ambiguous: boolean;
  suggestions: string[];
};

const HIGH_CONFIDENCE = 0.78;
const LOW_CONFIDENCE = 0.62;
const AMBIGUITY_GAP = 0.08;

const uniq = <T>(values: T[]) => Array.from(new Set(values));

const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const containsExplicitYear = (value: string) => /\b(?:19|20)\d{2}\b/.test(value);

const applyImplicitYearPolicy = (isoDate: string, now: Date, timezone: string): string => {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return isoDate;
  }

  const month = Number(match[2]);
  const day = Number(match[3]);
  const adjusted = resolveDateWithoutYear(`${day}.${month}`, now, timezone);
  return adjusted ?? isoDate;
};

const toIsoDate = (value: string): string | null => {
  const raw = value.trim();
  if (isIsoDate(raw)) {
    return raw;
  }

  const explicit = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!explicit) {
    return null;
  }

  const left = Number(explicit[1]);
  const right = Number(explicit[2]);
  const year = Number(explicit[3]);

  let day = left;
  let month = right;

  if (left <= 12 && right > 12) {
    month = left;
    day = right;
  }

  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 1900) {
    return null;
  }

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const rankedMatch = <T>(query: string, entries: T[], getLabel: (entry: T) => string): MatchResult<T> => {
  if (!query || entries.length === 0) {
    return {
      entry: null,
      score: 0,
      ambiguous: false,
      suggestions: [],
    };
  }

  const ranked = entries
    .map((entry) => ({
      entry,
      score: fuzzyScore(query, getLabel(entry)),
      label: getLabel(entry),
    }))
    .sort((left, right) => right.score - left.score);

  const top = ranked[0];
  const second = ranked[1];

  const ambiguous =
    Boolean(top && second) &&
    top.score >= LOW_CONFIDENCE &&
    second.score >= LOW_CONFIDENCE &&
    top.score - second.score < AMBIGUITY_GAP;

  return {
    entry: top?.entry ?? null,
    score: top?.score ?? 0,
    ambiguous,
    suggestions: ranked.slice(0, 3).map((entry) => entry.label),
  };
};

export class AssistantResolverService {
  async loadContext(companyId: string): Promise<AssistantCompanyContext> {
    const [employeesRes, statusesRes, tagTypesRes, tagsRes, employeeTagsRes] = await Promise.all([
      supabaseAdmin
        .from("employees")
        .select("id, name")
        .eq("company_id", companyId)
        .is("deleted_at", null),
      supabaseAdmin.from("statuses").select("id, name, deleted_at").eq("company_id", companyId),
      supabaseAdmin.from("tag_types").select("id, name").eq("company_id", companyId),
      supabaseAdmin.from("tags").select("id, tag_type_id, name").eq("company_id", companyId),
      supabaseAdmin.from("employee_tags").select("employee_id, tag_id").eq("company_id", companyId),
    ]);

    if (employeesRes.error) {
      throw employeesRes.error;
    }
    if (statusesRes.error) {
      throw statusesRes.error;
    }
    if (tagTypesRes.error) {
      throw tagTypesRes.error;
    }
    if (tagsRes.error) {
      throw tagsRes.error;
    }
    if (employeeTagsRes.error) {
      throw employeeTagsRes.error;
    }

    return {
      employees: (employeesRes.data as EmployeeRow[] | null) ?? [],
      statuses: (statusesRes.data as StatusRow[] | null) ?? [],
      tagTypes: (tagTypesRes.data as TagTypeRow[] | null) ?? [],
      tags: (tagsRes.data as TagRow[] | null) ?? [],
      employeeTags: (employeeTagsRes.data as EmployeeTagRow[] | null) ?? [],
    };
  }

  resolvePlan(
    plan: AssistantPlan,
    context: AssistantCompanyContext,
    timezone: string,
    now = new Date(),
    requestText = "",
  ): AssistantPlanResult {
    const language = plan.responseLanguage ?? "en";
    const requestHasExplicitYear = containsExplicitYear(requestText);

    if (plan.intent === "clarify") {
      return {
        kind: "clarify",
        responseLanguage: language,
        message: plan.clarificationQuestion ?? "Please clarify your request.",
      };
    }

    if (plan.intent === "reject") {
      return {
        kind: "reject",
        responseLanguage: language,
        message: plan.rejectionReason ?? "I cannot execute this command.",
      };
    }

    if (plan.operations.length === 0) {
      return {
        kind: "clarify",
        responseLanguage: language,
        message: "I did not detect executable operations. Please clarify.",
      };
    }

    const resolved: AssistantResolvedOperation[] = [];
    let lowConfidence = false;

    for (const operation of plan.operations) {
      const employeeResolution = this.resolveEmployees(operation, context);
      if (!employeeResolution.ok) {
        return {
          kind: "clarify",
          responseLanguage: language,
          message: employeeResolution.message,
        };
      }

      lowConfidence = lowConfidence || employeeResolution.lowConfidence || operation.confidence < HIGH_CONFIDENCE;
      const employeeIds = employeeResolution.employeeIds;

      switch (operation.type) {
        case "days_off_set_status": {
          const statusResolution = this.resolveStatus(operation.statusName ?? "", context);
          if (!statusResolution.ok) {
            return {
              kind: statusResolution.kind,
              responseLanguage: language,
              message: statusResolution.message,
            };
          }

          lowConfidence = lowConfidence || statusResolution.lowConfidence;

          const dates = this.resolveDates(operation, timezone, now, requestHasExplicitYear);
          if (!dates.ok) {
            return {
              kind: "clarify",
              responseLanguage: language,
              message: dates.message,
            };
          }

          resolved.push({
            type: "days_off_set_status",
            employeeIds,
            dates: dates.dates,
            statusId: statusResolution.statusId,
            confidence: Math.min(operation.confidence, employeeResolution.confidence, statusResolution.confidence),
          });
          break;
        }

        case "days_off_clear_status": {
          const dates = this.resolveDates(operation, timezone, now, requestHasExplicitYear);
          if (!dates.ok) {
            return {
              kind: "clarify",
              responseLanguage: language,
              message: dates.message,
            };
          }

          resolved.push({
            type: "days_off_clear_status",
            employeeIds,
            dates: dates.dates,
            confidence: Math.min(operation.confidence, employeeResolution.confidence),
          });
          break;
        }

        case "employee_set_birthday":
        case "employee_set_first_day": {
          const markerRawDate =
            operation.markerDate ?? (operation.dateRef?.kind === "single" ? operation.dateRef.date : undefined);

          if (!markerRawDate) {
            return {
              kind: "clarify",
              responseLanguage: language,
              message: "Missing date value for employee marker.",
            };
          }

          let iso = toIsoDate(markerRawDate) ?? resolveDateWithoutYear(markerRawDate, now, timezone);
          if (!iso) {
            return {
              kind: "clarify",
              responseLanguage: language,
              message: "Unable to parse the date.",
            };
          }

          if (!requestHasExplicitYear) {
            iso = applyImplicitYearPolicy(iso, now, timezone);
          }

          resolved.push({
            type: operation.type,
            employeeIds,
            date: iso,
            confidence: Math.min(operation.confidence, employeeResolution.confidence),
          });
          break;
        }

        case "employee_clear_birthday":
        case "employee_clear_first_day":
          resolved.push({
            type: operation.type,
            employeeIds,
            confidence: Math.min(operation.confidence, employeeResolution.confidence),
          });
          break;
      }
    }

    const requiresConfirmation =
      lowConfidence || resolved.some((operation) => operation.type === "days_off_clear_status");

    return {
      kind: "execute",
      responseLanguage: language,
      operations: resolved,
      requiresConfirmation,
      lowConfidence,
    };
  }

  private resolveEmployees(
    operation: AssistantPlannedOperation,
    context: AssistantCompanyContext,
  ): { ok: true; employeeIds: string[]; lowConfidence: boolean; confidence: number } | { ok: false; message: string } {
    const selector = operation.selector;
    let employeeIds: string[] = context.employees.map((entry) => entry.id);
    let lowConfidence = false;
    let confidence = 1;

    if (selector?.employeeNames && selector.employeeNames.length > 0) {
      const matched: string[] = [];

      for (const requestedName of selector.employeeNames) {
        const match = rankedMatch(requestedName, context.employees, (entry) => entry.name);

        if (!match.entry || match.score < LOW_CONFIDENCE) {
          return {
            ok: false,
            message: `I could not confidently match employee '${requestedName}'.`,
          };
        }

        if (match.ambiguous) {
          return {
            ok: false,
            message: `Ambiguous employee name '${requestedName}'. Possible matches: ${match.suggestions.join(", ")}.`,
          };
        }

        matched.push(match.entry.id);
        lowConfidence = lowConfidence || match.score < HIGH_CONFIDENCE;
        confidence = Math.min(confidence, match.score);
      }

      employeeIds = uniq(matched);
    }

    if (selector?.tagTypeName) {
      const typeMatch = rankedMatch(selector.tagTypeName, context.tagTypes, (entry) => entry.name);
      if (!typeMatch.entry || typeMatch.score < HIGH_CONFIDENCE || typeMatch.ambiguous) {
        return {
          ok: false,
          message: `I could not confidently match tag type '${selector.tagTypeName}'.`,
        };
      }

      confidence = Math.min(confidence, typeMatch.score);
      const scopedTags = context.tags.filter((entry) => entry.tag_type_id === typeMatch.entry?.id);

      if (selector.tagName) {
        const tagMatch = rankedMatch(selector.tagName, scopedTags, (entry) => entry.name);
        if (!tagMatch.entry || tagMatch.score < HIGH_CONFIDENCE || tagMatch.ambiguous) {
          return {
            ok: false,
            message: `I could not confidently match tag '${selector.tagName}'.`,
          };
        }

        confidence = Math.min(confidence, tagMatch.score);
        const byTag = uniq(
          context.employeeTags
            .filter((entry) => entry.tag_id === tagMatch.entry?.id)
            .map((entry) => entry.employee_id),
        );

        if (byTag.length === 0) {
          return {
            ok: false,
            message: `No employees found for tag '${selector.tagName}'.`,
          };
        }

        employeeIds = employeeIds.filter((id) => byTag.includes(id));
      }
    } else if (selector?.tagName) {
      const tagMatch = rankedMatch(selector.tagName, context.tags, (entry) => entry.name);
      if (!tagMatch.entry || tagMatch.score < HIGH_CONFIDENCE || tagMatch.ambiguous) {
        return {
          ok: false,
          message: `I could not confidently match tag '${selector.tagName}'.`,
        };
      }

      confidence = Math.min(confidence, tagMatch.score);
      const byTag = uniq(
        context.employeeTags
          .filter((entry) => entry.tag_id === tagMatch.entry?.id)
          .map((entry) => entry.employee_id),
      );

      if (byTag.length === 0) {
        return {
          ok: false,
          message: `No employees found for tag '${selector.tagName}'.`,
        };
      }

      employeeIds = employeeIds.filter((id) => byTag.includes(id));
    }

    if (employeeIds.length === 0) {
      return {
        ok: false,
        message: "No employees matched the provided selector.",
      };
    }

    return {
      ok: true,
      employeeIds,
      lowConfidence,
      confidence,
    };
  }

  private resolveStatus(
    statusName: string,
    context: AssistantCompanyContext,
  ):
    | { ok: true; statusId: string; lowConfidence: boolean; confidence: number }
    | { ok: false; kind: "clarify" | "reject"; message: string } {
    if (!statusName || statusName.trim().length === 0) {
      return {
        ok: false,
        kind: "clarify",
        message: "Please specify the status name.",
      };
    }

    const available = context.statuses.filter((entry) => entry.deleted_at === null);
    const match = rankedMatch(statusName, available, (entry) => entry.name);

    if (!match.entry || match.score < LOW_CONFIDENCE) {
      const suggestions = match.suggestions.length > 0 ? ` Closest: ${match.suggestions.join(", ")}.` : "";
      return {
        ok: false,
        kind: "reject",
        message: `Unknown status '${statusName}'.${suggestions}`,
      };
    }

    if (match.ambiguous) {
      return {
        ok: false,
        kind: "clarify",
        message: `Ambiguous status '${statusName}'. Possible matches: ${match.suggestions.join(", ")}.`,
      };
    }

    return {
      ok: true,
      statusId: match.entry.id,
      lowConfidence: match.score < HIGH_CONFIDENCE,
      confidence: match.score,
    };
  }

  private resolveDates(
    operation: AssistantPlannedOperation,
    timezone: string,
    now: Date,
    requestHasExplicitYear: boolean,
  ): { ok: true; dates: string[] } | { ok: false; message: string } {
    const dateRef = operation.dateRef;
    if (!dateRef) {
      return {
        ok: false,
        message: "Missing date or date range.",
      };
    }

    if (dateRef.kind === "this_week") {
      return {
        ok: true,
        dates: weekdaysForThisWeek(now, timezone),
      };
    }

    if (dateRef.kind === "single") {
      let resolved = toIsoDate(dateRef.date) ?? resolveDateWithoutYear(dateRef.date, now, timezone);
      if (!resolved) {
        return {
          ok: false,
          message: `Unable to parse date '${dateRef.date}'.`,
        };
      }

      if (!requestHasExplicitYear) {
        resolved = applyImplicitYearPolicy(resolved, now, timezone);
      }

      return {
        ok: true,
        dates: [resolved],
      };
    }

    let start = toIsoDate(dateRef.startDate) ?? resolveDateWithoutYear(dateRef.startDate, now, timezone);
    let end = toIsoDate(dateRef.endDate) ?? resolveDateWithoutYear(dateRef.endDate, now, timezone);

    if (!start || !end) {
      return {
        ok: false,
        message: `Unable to parse date range '${dateRef.startDate}' - '${dateRef.endDate}'.`,
      };
    }

    if (!requestHasExplicitYear) {
      start = applyImplicitYearPolicy(start, now, timezone);
      end = applyImplicitYearPolicy(end, now, timezone);
    }

    const dates = dateRangeWeekdays(start, end);
    if (dates.length === 0) {
      return {
        ok: false,
        message: "Date range does not include weekdays.",
      };
    }

    return {
      ok: true,
      dates,
    };
  }
}
