import { useCallback, useMemo, useState } from "react";

import { getSupabaseClient } from "../../../lib/supabaseClient";

type BrowserEnvWindow = typeof window & {
  __env?: Record<string, string | undefined>;
  env?: Record<string, string | undefined>;
};

const getOrchestratorBaseUrl = () => {
  if (typeof window === "undefined") {
    return "";
  }

  const browserWindow = window as BrowserEnvWindow;
  return (
    browserWindow.__env?.NEXT_PUBLIC_ORCHESTRATOR_URL ??
    browserWindow.env?.NEXT_PUBLIC_ORCHESTRATOR_URL ??
    process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ??
    window.location.origin
  );
};

type RequestMethod = "GET" | "POST" | "PUT" | "DELETE";

export function useAutomationSettings() {
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(
    async <T>(
      method: RequestMethod,
      path: string,
      body?: Record<string, unknown>,
    ): Promise<T> => {
      const baseUrl = getOrchestratorBaseUrl();
      if (!baseUrl) {
        throw new Error("NEXT_PUBLIC_ORCHESTRATOR_URL is not configured.");
      }

      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        throw new Error("Sign in is required.");
      }

      const url =
        method === "GET" && body
          ? `${baseUrl}${path}?${new URLSearchParams(
              Object.entries(body).reduce<Record<string, string>>((acc, [key, value]) => {
                if (value === undefined || value === null) {
                  return acc;
                }
                acc[key] = String(value);
                return acc;
              }, {}),
            ).toString()}`
          : `${baseUrl}${path}`;

      const response = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }),
      });

      const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
      if (!response.ok) {
        throw new Error((payload as { error?: string }).error ?? `HTTP ${response.status}`);
      }
      return payload;
    },
    [supabase],
  );

  const run = useCallback(
    async <T>(action: () => Promise<T>): Promise<T> => {
      setIsBusy(true);
      setError(null);
      try {
        return await action();
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : "Automation request failed";
        setError(message);
        throw requestError;
      } finally {
        setIsBusy(false);
      }
    },
    [],
  );

  return {
    isBusy,
    error,
    setError,
    request,
    run,
  };
}
