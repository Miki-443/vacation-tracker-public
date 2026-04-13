import { createPortal } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Bot, Eye, EyeOff, Link2, Play, RefreshCw, Save, ShieldCheck, Sparkles, X } from "lucide-react";

import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { useAutomationSettings } from "./useAutomationSettings";

type BotAssistantSettingsModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
};

type ProfileResponse = {
  role: string;
  canWrite: boolean;
  profile?: {
    id?: string;
    assistantHandle?: string;
    settings?: {
      aiTokenLimit?: number;
      assistantInstruction?: string;
      executionRole?: "moderator";
    };
  };
};

type IntegrationRecord = {
  provider: "webchat" | "telegram" | "slack" | "teams" | string;
  connected: boolean;
  status: string;
  channelBindingId?: string | null;
  privateConnected?: boolean;
  groupCount?: number;
  workspaceName?: string | null;
  channelName?: string | null;
};

type NotificationsState = {
  daysOff: boolean;
  birthdays: boolean;
  anniversary: boolean;
};

type ScheduleRecord = {
  id: string;
  name: string;
  channelBindingId: string;
  cronExpr: string;
  timezone: string;
  template: string;
  isActive: boolean;
  notifications?: NotificationsState;
};

type NotificationChannelOption = {
  provider: "telegram" | "slack";
  bindingId: string;
  label: string;
};

type ApiClientRecord = {
  id: string;
  name: string;
};

type DebugNotifyResponse = {
  runId: string;
  status: string;
  completed: boolean;
  provider: string;
  externalChannelId: string;
  timezone: string;
  notifications: NotificationsState;
  errorCode?: string | null;
  errorMessage?: string | null;
  steps?: Array<{
    step_type?: string;
    status?: string;
    error_message?: string | null;
  }>;
  deliveryJobs?: Array<{
    status?: string;
    provider?: string;
    error_message?: string | null;
  }>;
};

const modalStyles: Record<string, CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.55)",
    zIndex: 2300,
  },
  container: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "min(920px, calc(100% - 32px))",
    maxHeight: "90vh",
    background: "#fdfdfd",
    borderRadius: 18,
    border: "1px solid #e5e7eb",
    boxShadow: "0 28px 80px rgba(15, 23, 42, 0.22)",
    zIndex: 2310,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 18px",
    borderBottom: "1px solid #e5e7eb",
    background: "#f6f7fb",
  },
  body: {
    padding: "18px 20px 20px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 20,
    background: "#fdfdfd",
  },
  section: {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    padding: "14px 16px",
    boxShadow: "0 10px 36px rgba(0, 0, 0, 0.06)",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  sectionTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: "#111827",
    letterSpacing: "-0.01em",
  },
  sectionDivider: {
    height: 1,
    background: "#e5e7eb",
  },
  integrationRow: {
    display: "grid",
    gridTemplateColumns: "140px 1fr auto",
    alignItems: "center",
    gap: 12,
    padding: "6px 0",
  },
  footer: {
    borderTop: "1px solid #e5e7eb",
    background: "#f6f7fb",
    padding: "8px 20px",
    fontSize: 12,
    color: "#6b7280",
  },
};

type UtcTimezoneOption = {
  value: string;
  label: string;
};

const utcTimezoneOptions: UtcTimezoneOption[] = Array.from({ length: 25 }, (_, index) => {
  const offset = index - 12;
  if (offset === 0) {
    return {
      value: "UTC",
      label: "UTC±00:00",
    };
  }
  const absolute = Math.abs(offset);
  const sign = offset > 0 ? "+" : "-";
  const timezoneValue = offset > 0 ? `Etc/GMT-${absolute}` : `Etc/GMT+${absolute}`;
  return {
    value: timezoneValue,
    label: `UTC${sign}${String(absolute).padStart(2, "0")}:00`,
  };
});

const toCronExpr = (timeValue: string) => {
  const [hoursRaw, minutesRaw] = timeValue.split(":");
  const hours = Number(hoursRaw ?? "9");
  const minutes = Number(minutesRaw ?? "0");
  const safeHours = Number.isNaN(hours) ? 9 : Math.min(Math.max(hours, 0), 23);
  const safeMinutes = Number.isNaN(minutes) ? 0 : Math.min(Math.max(minutes, 0), 59);
  return `${safeMinutes} ${safeHours} * * *`;
};

const parseCronTime = (cronExpr: string | null | undefined) => {
  if (!cronExpr) {
    return "09:00";
  }
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length < 2) {
    return "09:00";
  }
  const minutes = Number(parts[0]);
  const hours = Number(parts[1]);
  if (Number.isNaN(minutes) || Number.isNaN(hours)) {
    return "09:00";
  }
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

const statusLabel = (integration: IntegrationRecord | null) => {
  if (!integration) {
    return "Not connected";
  }
  return integration.connected ? "Connected" : "Disconnected";
};

const buildNotificationChannelOptions = (integrations: IntegrationRecord[]): NotificationChannelOption[] => {
  const options: NotificationChannelOption[] = [];
  const telegram = integrations.find((entry) => entry.provider === "telegram") ?? null;
  if (telegram?.connected && telegram.channelBindingId) {
    options.push({
      provider: "telegram",
      bindingId: telegram.channelBindingId,
      label:
        telegram.groupCount && telegram.groupCount > 0
          ? `Telegram group (${telegram.groupCount})`
          : telegram.privateConnected
            ? "Telegram private chat"
            : "Telegram",
    });
  }

  const slack = integrations.find((entry) => entry.provider === "slack") ?? null;
  if (slack?.connected && slack.channelBindingId) {
    const channelName = slack.channelName ? ` #${slack.channelName}` : "";
    const workspaceName = slack.workspaceName ? ` (${slack.workspaceName})` : "";
    options.push({
      provider: "slack",
      bindingId: slack.channelBindingId,
      label: `Slack${channelName}${workspaceName}`,
    });
  }

  return options;
};

export function BotAssistantSettingsModal({
  open,
  onOpenChange,
  companyId,
}: BotAssistantSettingsModalProps) {
  const { isBusy, error, request, run } = useAutomationSettings();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationRecord[]>([]);
  const [dailySchedulesByBinding, setDailySchedulesByBinding] = useState<Record<string, ScheduleRecord>>({});
  const [enabledNotificationBindings, setEnabledNotificationBindings] = useState<Record<string, boolean>>({});
  const [timezone, setTimezone] = useState("UTC");
  const [notificationTime, setNotificationTime] = useState("09:00");
  const [notifications, setNotifications] = useState<NotificationsState>({
    daysOff: true,
    birthdays: true,
    anniversary: true,
  });
  const [apiClients, setApiClients] = useState<ApiClientRecord[]>([]);
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null);
  const [secretVisible, setSecretVisible] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [debugResults, setDebugResults] = useState<DebugNotifyResponse[]>([]);

  const titleId = useId();
  const descriptionId = useId();
  const timePickerInputId = useId();
  const timePickerInputRef = useRef<HTMLInputElement | null>(null);

  const canWrite = Boolean(profile?.canWrite);
  const role = profile?.role ?? "viewer";

  const timezoneOptions = useMemo(() => utcTimezoneOptions, []);
  const timezoneValues = useMemo(() => new Set(timezoneOptions.map((entry) => entry.value)), [timezoneOptions]);

  const telegramIntegration = useMemo(
    () => integrations.find((entry) => entry.provider === "telegram") ?? null,
    [integrations],
  );
  const slackIntegration = useMemo(
    () => integrations.find((entry) => entry.provider === "slack") ?? null,
    [integrations],
  );

  const notificationChannelOptions = useMemo(
    () => buildNotificationChannelOptions(integrations),
    [integrations],
  );
  const selectedNotificationBindingIds = useMemo(
    () =>
      notificationChannelOptions
        .filter((entry) => enabledNotificationBindings[entry.bindingId] === true)
        .map((entry) => entry.bindingId),
    [enabledNotificationBindings, notificationChannelOptions],
  );

  const openTimePicker = () => {
    const input = timePickerInputRef.current;
    if (!input) {
      return;
    }
    input.showPicker?.();
    input.focus({ preventScroll: true });
  };

  const loadAll = async () => {
    if (!companyId) {
      return;
    }

    const [profileData, integrationData, scheduleData, apiData] = await Promise.all([
      request<ProfileResponse>("GET", "/v1/control/profile", { companyId }),
      request<{ integrations: IntegrationRecord[] }>("GET", "/v1/control/integrations", { companyId }),
      request<{ schedules: ScheduleRecord[] }>("GET", "/v1/control/schedules", { companyId }),
      request<{ clients: ApiClientRecord[] }>("GET", "/v1/control/api-clients", { companyId }),
    ]);

    setProfile(profileData);
    setIntegrations(integrationData.integrations ?? []);
    setApiClients(apiData.clients ?? []);
    const options = buildNotificationChannelOptions(integrationData.integrations ?? []);
    const optionSet = new Set(options.map((entry) => entry.bindingId));
    const schedules = (scheduleData.schedules ?? []).filter((entry) => entry.name === "Daily Notifications");
    const byBinding: Record<string, ScheduleRecord> = {};
    schedules.forEach((entry) => {
      if (!optionSet.has(entry.channelBindingId)) {
        return;
      }
      const current = byBinding[entry.channelBindingId];
      if (!current || (!current.isActive && entry.isActive)) {
        byBinding[entry.channelBindingId] = entry;
      }
    });
    setDailySchedulesByBinding(byBinding);

    const enabledMap: Record<string, boolean> = {};
    options.forEach((entry) => {
      enabledMap[entry.bindingId] = Boolean(byBinding[entry.bindingId]?.isActive);
    });
    setEnabledNotificationBindings(enabledMap);

    const targetSchedule = schedules.find((entry) => entry.isActive) ?? schedules[0] ?? null;
    if (targetSchedule) {
      setTimezone(
        targetSchedule.timezone && timezoneValues.has(targetSchedule.timezone) ? targetSchedule.timezone : "UTC",
      );
      setNotificationTime(parseCronTime(targetSchedule.cronExpr));
      setNotifications({
        daysOff: targetSchedule.notifications?.daysOff ?? true,
        birthdays: targetSchedule.notifications?.birthdays ?? true,
        anniversary: targetSchedule.notifications?.anniversary ?? true,
      });
    }

  };

  useEffect(() => {
    const available = new Set(notificationChannelOptions.map((option) => option.bindingId));
    setEnabledNotificationBindings((prev) => {
      const next: Record<string, boolean> = {};
      notificationChannelOptions.forEach((option) => {
        next[option.bindingId] = prev[option.bindingId] ?? false;
      });
      if (Object.keys(next).length === Object.keys(prev).length && Object.keys(next).every((key) => next[key] === prev[key])) {
        return prev;
      }
      return next;
    });
    setDailySchedulesByBinding((prev) => {
      const next: Record<string, ScheduleRecord> = {};
      Object.entries(prev).forEach(([bindingId, schedule]) => {
        if (available.has(bindingId)) {
          next[bindingId] = schedule;
        }
      });
      if (Object.keys(next).length === Object.keys(prev).length) {
        return prev;
      }
      return next;
    });
  }, [notificationChannelOptions]);

  useEffect(() => {
    if (!open || !companyId) {
      return;
    }
    void run(async () => {
      setInfoMessage(null);
      setDebugResults([]);
      await loadAll();
    });
  }, [companyId, open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div>
      <div style={modalStyles.backdrop} onClick={() => onOpenChange(false)} />
      <div
        style={modalStyles.container}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div style={modalStyles.header}>
          <div className="flex items-center gap-3">
            <Bot className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                Automation Settings
              </h2>
              <p id={descriptionId} className="text-xs text-gray-500">
                Role: {role} {canWrite ? "• write access" : "• read-only"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              disabled={isBusy}
              onClick={() =>
                void run(async () => {
                  await loadAll();
                  setInfoMessage("Data refreshed.");
                })
              }
            >
              <RefreshCw className="mr-1 h-4 w-4" />
              Refresh
            </Button>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div style={modalStyles.body}>
          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}
          {infoMessage ? (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {infoMessage}
            </div>
          ) : null}

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section style={modalStyles.section}>
              <div style={modalStyles.sectionTitleRow}>
                <Link2 className="h-4 w-4 text-gray-600" />
                <h3 style={modalStyles.sectionTitle}>Integrations</h3>
              </div>
              <div style={modalStyles.sectionDivider} />

              <div className="flex flex-col">
                <div style={modalStyles.integrationRow}>
                  <div className="text-sm font-medium text-gray-900">Telegram</div>
                  <div className="text-xs text-gray-500">
                    {telegramIntegration?.connected
                      ? `${telegramIntegration.privateConnected ? "Private connected" : "Private not linked"} • Groups: ${telegramIntegration.groupCount ?? 0}`
                      : statusLabel(telegramIntegration)}
                  </div>
                  <Button
                    size="sm"
                    variant={telegramIntegration?.connected ? "destructive" : "default"}
                    disabled={!canWrite}
                    onClick={() =>
                      void run(async () => {
                        if (!companyId) return;
                        if (telegramIntegration?.connected) {
                          await request("POST", "/v1/control/integrations/telegram/disconnect", { companyId });
                          await loadAll();
                          setInfoMessage("Telegram disconnected.");
                          return;
                        }
                        const result = await request<{ deepLink: string }>(
                          "POST",
                          "/v1/control/integrations/telegram/connect-link",
                          { companyId },
                        );
                        window.open(result.deepLink, "_blank", "noopener,noreferrer");
                        setInfoMessage("Telegram deep link created. Continue onboarding in bot chat.");
                      })
                    }
                  >
                    {telegramIntegration?.connected ? "Disconnect" : "Connect"}
                  </Button>
                </div>

                <div style={{ ...modalStyles.integrationRow, borderTop: "1px solid #e5e7eb" }}>
                  <div className="text-sm font-medium text-gray-900">Slack</div>
                  <div className="text-xs text-gray-500">{statusLabel(slackIntegration)}</div>
                  <Button
                    size="sm"
                    variant={slackIntegration?.connected ? "destructive" : "default"}
                    disabled={!canWrite}
                    onClick={() =>
                      void run(async () => {
                        if (!companyId) return;
                        if (slackIntegration?.connected) {
                          await request("POST", "/v1/control/integrations/slack/disconnect", { companyId });
                          await loadAll();
                          setInfoMessage("Slack disconnected.");
                          return;
                        }
                        const result = await request<{ installUrl: string }>(
                          "POST",
                          "/v1/control/integrations/slack/install-url",
                          { companyId },
                        );
                        window.open(result.installUrl, "_blank", "noopener,noreferrer");
                      })
                    }
                  >
                    {slackIntegration?.connected ? "Disconnect" : "Connect"}
                  </Button>
                </div>

                <div style={modalStyles.sectionDivider} />

                <div className="pt-2">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-gray-900">Custom API Secret</div>
                      <div className="text-xs text-gray-500">Generate a one-time secret for custom integrations.</div>
                    </div>
                    <Button
                      size="sm"
                      disabled={!canWrite}
                      onClick={() =>
                        void run(async () => {
                          if (!companyId) return;

                          let clientId = apiClients[0]?.id;
                          if (!clientId) {
                            const created = await request<{ client: ApiClientRecord }>(
                              "POST",
                              "/v1/control/api-clients",
                              {
                                companyId,
                                name: "Custom integration",
                                scopes: ["control:read", "control:write"],
                              },
                            );
                            clientId = created.client.id;
                          }

                          const token = await request<{ token: { value: string } }>(
                            "POST",
                            "/v1/control/api-tokens",
                            {
                              companyId,
                              apiClientId: clientId,
                              label: `custom-${Date.now()}`,
                              scopes: ["control:read", "control:write"],
                            },
                          );
                          setGeneratedSecret(token.token.value);
                          setSecretVisible(false);
                          await loadAll();
                          setInfoMessage("API secret generated. Save it now, it is shown only once.");
                        })
                      }
                    >
                      Generate API Secret
                    </Button>
                  </div>

                  {generatedSecret ? (
                    <div className="flex gap-2">
                      <Input type={secretVisible ? "text" : "password"} value={generatedSecret} readOnly />
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => setSecretVisible((prev) => !prev)}
                      >
                        {secretVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>

            <section style={modalStyles.section}>
              <div style={modalStyles.sectionTitleRow}>
                <Sparkles className="h-4 w-4 text-gray-600" />
                <h3 style={modalStyles.sectionTitle}>Notifications</h3>
              </div>
              <div style={modalStyles.sectionDivider} />

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                  columnGap: 16,
                  alignItems: "end",
                }}
              >
                <div className="space-y-2" style={{ minWidth: 0 }}>
                  <Label>Time zone</Label>
                  <Select value={timezone} onValueChange={setTimezone}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select time zone" />
                    </SelectTrigger>
                    <SelectContent>
                      {timezoneOptions.map((entry) => (
                        <SelectItem key={entry.value} value={entry.value}>
                          {entry.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2" style={{ minWidth: 0 }}>
                  <Label htmlFor={timePickerInputId}>Delivery time</Label>
                  <div style={{ position: "relative" }}>
                    <input
                      ref={timePickerInputRef}
                      id={timePickerInputId}
                      type="time"
                      value={notificationTime}
                      onChange={(event) => setNotificationTime(event.target.value)}
                      onKeyDown={(event) => event.preventDefault()}
                      onBeforeInput={(event) => event.preventDefault()}
                      onPaste={(event) => event.preventDefault()}
                      tabIndex={-1}
                      className="h-9 w-full rounded-md border border-input bg-input-background px-3 py-1 text-sm text-gray-900 outline-none"
                      style={{
                        userSelect: "none",
                        WebkitUserSelect: "none",
                        MozUserSelect: "none",
                        caretColor: "transparent",
                      }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={openTimePicker}
                      className="absolute inset-0 rounded-md"
                      style={{ background: "transparent" }}
                      aria-label="Open delivery time picker"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-1 space-y-2">
                <Label>Delivery channels</Label>
                {notificationChannelOptions.length === 0 ? (
                  <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                    Connect Telegram or Slack first.
                  </div>
                ) : (
                  <div className="flex flex-col rounded-lg border border-gray-200 bg-white px-3 py-1">
                    {notificationChannelOptions.map((entry, index) => (
                      <div
                        key={entry.bindingId}
                        className={`flex items-center justify-between py-2 ${index > 0 ? "border-t border-gray-200" : ""}`}
                      >
                        <span className="text-sm text-gray-800">{entry.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEnabledNotificationBindings((prev) => ({
                              ...prev,
                              [entry.bindingId]: !(prev[entry.bindingId] === true),
                            }))
                          }
                          disabled={!canWrite}
                          className={`min-w-[64px] rounded-md border px-3 py-1 text-xs font-semibold transition ${
                            canWrite ? "" : "cursor-not-allowed opacity-60"
                          }`}
                          style={
                            enabledNotificationBindings[entry.bindingId] === true
                              ? {
                                  borderColor: "#d1d5db",
                                  backgroundColor: "#ffffff",
                                  color: "#111827",
                                }
                              : {
                                  borderColor: "#111827",
                                  backgroundColor: "#111827",
                                  color: "#ffffff",
                                }
                          }
                        >
                          {enabledNotificationBindings[entry.bindingId] === true ? "ON" : "OFF"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <Checkbox
                    checked={notifications.daysOff}
                    onCheckedChange={(value) =>
                      setNotifications((prev) => ({ ...prev, daysOff: value === true }))
                    }
                  />
                  Days off
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <Checkbox
                    checked={notifications.birthdays}
                    onCheckedChange={(value) =>
                      setNotifications((prev) => ({ ...prev, birthdays: value === true }))
                    }
                  />
                  Birthdays
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <Checkbox
                    checked={notifications.anniversary}
                    onCheckedChange={(value) =>
                      setNotifications((prev) => ({ ...prev, anniversary: value === true }))
                    }
                  />
                  Anniversary
                </label>
              </div>

              <div className="mt-2 flex flex-wrap justify-end gap-2">
                <Button
                  disabled={!canWrite || !companyId || selectedNotificationBindingIds.length === 0}
                  onClick={() =>
                    void run(async () => {
                      if (!companyId || selectedNotificationBindingIds.length === 0) {
                        setInfoMessage("No active notification channel. Connect Telegram or Slack.");
                        return;
                      }

                      const upsertRequests = notificationChannelOptions.map((option) => {
                        if (!selectedNotificationBindingIds.includes(option.bindingId)) {
                          return Promise.resolve();
                        }
                        const existing = dailySchedulesByBinding[option.bindingId];
                        return request("POST", "/v1/control/schedules", {
                          companyId,
                          id: existing?.id ?? undefined,
                          channelBindingId: option.bindingId,
                          name: "Daily Notifications",
                          cronExpr: toCronExpr(notificationTime),
                          timezone,
                          template: "daily_summary",
                          isActive: true,
                          notifications,
                        });
                      });

                      const pauseRequests = notificationChannelOptions.map((option) => {
                        if (selectedNotificationBindingIds.includes(option.bindingId)) {
                          return Promise.resolve();
                        }
                        const existing = dailySchedulesByBinding[option.bindingId];
                        if (!existing?.isActive) {
                          return Promise.resolve();
                        }
                        return request("POST", `/v1/control/schedules/${existing.id}/pause`, {
                          companyId,
                        });
                      });

                      await Promise.all([...upsertRequests, ...pauseRequests]);

                      await loadAll();
                      setInfoMessage(`Notification schedules saved for ${selectedNotificationBindingIds.length} channel(s).`);
                    })
                  }
                >
                  <Save className="mr-1 h-4 w-4" />
                  Save Notifications
                </Button>
                <Button
                  variant="outline"
                  disabled={!canWrite || !companyId || selectedNotificationBindingIds.length === 0}
                  onClick={() =>
                    void run(async () => {
                      if (!companyId || selectedNotificationBindingIds.length === 0) {
                        return;
                      }
                      const results = await Promise.all(
                        selectedNotificationBindingIds.map((bindingId) =>
                          request<DebugNotifyResponse>("POST", "/v1/control/notifications/debug-now", {
                            companyId,
                            channelBindingId: bindingId,
                            timezone,
                            notifications,
                          }),
                        ),
                      );
                      setDebugResults(results);
                      const deliveredCount = results.filter((entry) => entry.completed).length;
                      setInfoMessage(`Debug notifications sent to ${deliveredCount}/${results.length} channel(s).`);
                    })
                  }
                >
                  <Play className="mr-1 h-4 w-4" />
                  Send Debug Now
                </Button>
              </div>

              {debugResults.length > 0 ? (
                <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 text-xs text-gray-700">
                  <div className="font-medium text-gray-900">Debug result</div>
                  {debugResults.map((result) => (
                    <div key={result.runId} className="mt-2 rounded border border-gray-200 bg-white px-2 py-2">
                      <div>
                        Provider: {result.provider} | Run: {result.runId}
                      </div>
                      <div>
                        Status: {result.status}
                        {result.errorMessage ? ` | Error: ${result.errorMessage}` : ""}
                      </div>
                      <div>
                        Delivery:{" "}
                        {(result.deliveryJobs ?? [])
                          .map((entry) => `${entry.provider ?? "?"}:${entry.status ?? "unknown"}${entry.error_message ? ` (${entry.error_message})` : ""}`)
                          .join(" | ") || "no delivery jobs"}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>

            <section style={modalStyles.section}>
              <div style={modalStyles.sectionTitleRow}>
                <ShieldCheck className="h-4 w-4 text-gray-600" />
                <h3 style={modalStyles.sectionTitle}>AI Assistant</h3>
              </div>
              <div style={modalStyles.sectionDivider} />

              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                AI assistant has <strong>moderator-level</strong> data access.
              </div>

              <div className="mt-3 grid gap-3">
                <div className="space-y-2">
                  <Label>Token limit</Label>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                    100000/100000 - 100%
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Instruction</Label>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 text-sm text-gray-700">
                    <p>1. Connect Telegram or Slack in the Integrations section.</p>
                    <p className="mt-1">2. Enable one or several delivery channels and save notification schedule.</p>
                    <p className="mt-1">3. Every day at configured time the bot sends a summary: days off, birthdays, and anniversaries.</p>
                    <p className="mt-1">4. Use &quot;Send Debug Now&quot; to trigger an instant delivery test for selected channels.</p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div style={modalStyles.footer}>
          Desktop control plane only in this phase.
        </div>
      </div>
    </div>,
    document.body,
  );
}



