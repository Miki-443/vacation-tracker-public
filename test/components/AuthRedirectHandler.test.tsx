import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuthRedirectHandler from "@/components/AuthRedirectHandler";

const getSupabaseClientMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseClient", () => ({
  getSupabaseClient: getSupabaseClientMock,
}));

describe("AuthRedirectHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/");
  });

  it("exchanges OAuth code and clears search params", async () => {
    const exchangeCodeForSession = vi.fn().mockResolvedValue(undefined);
    getSupabaseClientMock.mockReturnValue({
      auth: {
        exchangeCodeForSession,
      },
    });

    window.history.replaceState({}, "", "/callback?code=test-code#state");
    render(<AuthRedirectHandler />);

    await waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledWith("test-code");
    });

    expect(window.location.search).toBe("");
    expect(window.location.pathname).toBe("/callback");
    expect(window.location.hash).toBe("#state");
  });

  it("clears error query params without calling code exchange", async () => {
    const exchangeCodeForSession = vi.fn().mockResolvedValue(undefined);
    getSupabaseClientMock.mockReturnValue({
      auth: {
        exchangeCodeForSession,
      },
    });

    window.history.replaceState({}, "", "/callback?error=access_denied#state");
    render(<AuthRedirectHandler />);

    await waitFor(() => {
      expect(window.location.search).toBe("");
    });

    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/callback");
    expect(window.location.hash).toBe("#state");
  });
});
