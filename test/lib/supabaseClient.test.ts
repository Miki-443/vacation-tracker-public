// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const createClientMock = vi.hoisted(() => vi.fn());

vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

const ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
] as const;

describe("getSupabaseClient", () => {
  beforeEach(() => {
    vi.resetModules();
    createClientMock.mockReset();

    for (const key of ENV_KEYS) {
      delete process.env[key];
    }

    delete (globalThis as { window?: unknown }).window;
  });

  it("creates a client from NEXT_PUBLIC credentials", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    const fakeClient = { id: "client-1" };
    createClientMock.mockReturnValue(fakeClient);

    const { getSupabaseClient } = await import("@/lib/supabaseClient");
    const client = getSupabaseClient();

    expect(client).toBe(fakeClient);
    expect(createClientMock).toHaveBeenCalledWith(
      "https://test.supabase.co",
      "anon-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        }),
      }),
    );
  });

  it("returns cached instance between calls", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    const fakeClient = { id: "client-2" };
    createClientMock.mockReturnValue(fakeClient);

    const { getSupabaseClient } = await import("@/lib/supabaseClient");
    const first = getSupabaseClient();
    const second = getSupabaseClient();

    expect(first).toBe(second);
    expect(createClientMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to browser-injected env values", async () => {
    (globalThis as { window?: Record<string, unknown> }).window = {
      __env: {
        VITE_SUPABASE_URL: "https://browser.supabase.co",
      },
      env: {
        VITE_SUPABASE_ANON_KEY: "browser-anon-key",
      },
    };

    const fakeClient = { id: "client-3" };
    createClientMock.mockReturnValue(fakeClient);

    const { getSupabaseClient } = await import("@/lib/supabaseClient");
    const client = getSupabaseClient();

    expect(client).toBe(fakeClient);
    expect(createClientMock).toHaveBeenCalledWith(
      "https://browser.supabase.co",
      "browser-anon-key",
      expect.any(Object),
    );
  });

  it("throws when credentials are not configured", async () => {
    const { getSupabaseClient } = await import("@/lib/supabaseClient");

    expect(() => getSupabaseClient()).toThrow("Supabase credentials are not configured.");
    expect(createClientMock).not.toHaveBeenCalled();
  });
});
