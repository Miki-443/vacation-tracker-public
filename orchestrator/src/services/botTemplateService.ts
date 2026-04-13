import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import type { ScheduleTemplate } from "../contracts/control.js";

type BuildTemplateInput = {
  companyId: string;
  template: ScheduleTemplate;
  scheduleName: string;
  timezone?: string;
  notifications?: {
    daysOff?: boolean;
    birthdays?: boolean;
    anniversary?: boolean;
  };
};

export class BotTemplateService {
  async buildMessage(input: BuildTemplateInput): Promise<string> {
    const now = new Date();
    const todayIso = this.toDateInTimezoneIso(now, input.timezone ?? "UTC");

    const [{ data: employees }, { data: statuses }, { data: todayDaysOff }] = await Promise.all([
      supabaseAdmin
        .from("employees")
        .select("id, name, birthday, first_day")
        .eq("company_id", input.companyId)
        .is("deleted_at", null),
      supabaseAdmin
        .from("statuses")
        .select("id, name, emoji")
        .eq("company_id", input.companyId)
        .is("deleted_at", null),
      supabaseAdmin
        .from("days_off")
        .select("employee_id, status_id")
        .eq("company_id", input.companyId)
        .eq("date", todayIso),
    ]);

    const employeeList =
      ((employees as Array<{ id: string; name: string; birthday: string | null; first_day: string | null }> | null) ?? []).slice();
    const statusList = ((statuses as Array<{ id: string; name: string; emoji: string | null }> | null) ?? []).slice();
    const dayOffList = ((todayDaysOff as Array<{ employee_id: string; status_id: string | null }> | null) ?? []).slice();

    const employeeById = new Map(employeeList.map((entry) => [entry.id, entry]));
    const statusById = new Map(statusList.map((entry) => [entry.id, entry]));
    const notifications = {
      daysOff: input.notifications?.daysOff ?? true,
      birthdays: input.notifications?.birthdays ?? true,
      anniversary: input.notifications?.anniversary ?? true,
    };

    const lines: string[] = [];
    const todayFormatted = this.formatHumanDate(now, input.timezone ?? "UTC");
    lines.push(`📅 Today, ${todayFormatted}`);

    if (notifications.daysOff) {
      const namesByStatusId = new Map<string, string[]>();

      dayOffList.forEach((entry) => {
        const employee = employeeById.get(entry.employee_id);
        if (!employee || !entry.status_id) {
          return;
        }
        const status = statusById.get(entry.status_id);
        if (!status) {
          return;
        }
        const existing = namesByStatusId.get(status.id) ?? [];
        namesByStatusId.set(status.id, [...existing, employee.name]);
      });

      statusList.forEach((status) => {
        const names = namesByStatusId.get(status.id);
        if (!names || names.length === 0) {
          return;
        }
        const label = `${status.emoji ? `${status.emoji} ` : ""}${status.name}`;
        lines.push(`${label}: ${names.join(", ")}`);
      });
    }

    if (notifications.birthdays) {
      const birthdays = employeeList
        .filter((entry) => this.isSameMonthDay(entry.birthday, todayIso))
        .map((entry) => entry.name);
      if (birthdays.length > 0) {
        lines.push(`🎂 Birthdays: ${birthdays.join(", ")}`);
      }
    }

    if (notifications.anniversary) {
      const anniversaries = employeeList
        .map((entry) => {
          if (!entry.first_day || !this.isSameMonthDay(entry.first_day, todayIso)) {
            return null;
          }
          const years = this.fullYearsBetween(entry.first_day, todayIso);
          if (years <= 0) {
            return null;
          }
          return `${entry.name} - ${years} year${years === 1 ? "" : "s"}`;
        })
        .filter((entry): entry is string => Boolean(entry));
      if (anniversaries.length > 0) {
        lines.push(`🏅 Anniversary: ${anniversaries.join(", ")}`);
      }
    }

    if (lines.length === 1) {
      lines.push("✅ No scheduled events today.");
    }

    return `${input.scheduleName}\n${lines.join("\n")}`;
  }

  private toDateInTimezoneIso(date: Date, timezone: string): string {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(date);
  }

  private formatHumanDate(date: Date, timezone: string): string {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  private isSameMonthDay(value: string | null, todayIso: string): boolean {
    if (!value) {
      return false;
    }
    const normalized = value.slice(0, 10);
    return normalized.slice(5, 10) === todayIso.slice(5, 10);
  }

  private fullYearsBetween(startDateIso: string, endDateIso: string): number {
    const start = new Date(`${startDateIso.slice(0, 10)}T00:00:00.000Z`);
    const end = new Date(`${endDateIso.slice(0, 10)}T00:00:00.000Z`);
    let years = end.getUTCFullYear() - start.getUTCFullYear();
    const endMonthDay = `${String(end.getUTCMonth() + 1).padStart(2, "0")}-${String(end.getUTCDate()).padStart(2, "0")}`;
    const startMonthDay = `${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}`;
    if (endMonthDay < startMonthDay) {
      years -= 1;
    }
    return years;
  }
}
