// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const createClientMock = vi.hoisted(() => vi.fn());

vi.mock("@supabase/supabase-js", () => ({
  createClient: createClientMock,
}));

describe("supabaseServer", () => {
  beforeEach(() => {
    vi.resetModules();
    createClientMock.mockReset();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it("throws on import when required env vars are missing", async () => {
    await expect(import("@/lib/supabaseServer")).rejects.toThrow(
      "Supabase URL or SERVICE role key not set in env",
    );
  });

  it("creates server client with service credentials", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://server.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";

    const fakeClient = { id: "server-client" };
    createClientMock.mockReturnValue(fakeClient);

    const { supabaseServer } = await import("@/lib/supabaseServer");

    expect(supabaseServer).toBe(fakeClient);
    expect(createClientMock).toHaveBeenCalledWith(
      "https://server.supabase.co",
      "service-role-key",
      { auth: { persistSession: false } },
    );
  });
});
