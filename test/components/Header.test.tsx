import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Header from "@/components/Header";

const useAccountMock = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/AccountContext", () => ({
  useAccount: useAccountMock,
}));

const jsonResponse = (data: unknown) =>
  Promise.resolve({
    ok: true,
    json: async () => data,
  } as Response);

describe("Header", () => {
  beforeEach(() => {
    useAccountMock.mockReset();
    vi.clearAllMocks();
  });

  it("renders accounts and changes selected account", async () => {
    const setAccountId = vi.fn();

    useAccountMock.mockReturnValue({
      accountId: "acc-1",
      setAccountId,
      refreshAccounts: vi.fn(),
      accounts: [
        { id: "acc-1", name: "Main" },
        { id: "acc-2", name: "Ops" },
      ],
    });

    render(<Header />);

    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox"), "acc-2");

    expect(setAccountId).toHaveBeenCalledWith("acc-2");
    expect(screen.getByRole("option", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Ops" })).toBeInTheDocument();
  });

  it("creates a new account and refreshes list", async () => {
    const refreshAccounts = vi.fn().mockResolvedValue(undefined);

    useAccountMock.mockReturnValue({
      accountId: "acc-1",
      setAccountId: vi.fn(),
      refreshAccounts,
      accounts: [{ id: "acc-1", name: "Main" }],
    });

    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => jsonResponse({ id: "acc-2" })));
    vi.spyOn(window, "prompt").mockReturnValue("New Team");

    render(<Header />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "+" }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/accounts",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "New Team" }),
        }),
      );
    });

    expect(refreshAccounts).toHaveBeenCalledTimes(1);
  });

  it("does not call API when account name prompt is cancelled", async () => {
    const refreshAccounts = vi.fn();

    useAccountMock.mockReturnValue({
      accountId: "acc-1",
      setAccountId: vi.fn(),
      refreshAccounts,
      accounts: [{ id: "acc-1", name: "Main" }],
    });

    vi.stubGlobal("fetch", vi.fn());
    vi.spyOn(window, "prompt").mockReturnValue(null);

    render(<Header />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "+" }));

    expect(fetch).not.toHaveBeenCalled();
    expect(refreshAccounts).not.toHaveBeenCalled();
  });
});
