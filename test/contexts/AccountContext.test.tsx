import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountProvider, useAccount } from "@/contexts/AccountContext";

const jsonResponse = (data: unknown, ok = true) =>
  Promise.resolve({
    ok,
    json: async () => data,
  } as Response);

function AccountContextProbe() {
  const { accountId, accounts, setAccountId, refreshAccounts } = useAccount();

  return (
    <div>
      <div data-testid="account-id">{accountId ?? "none"}</div>
      <div data-testid="account-count">{accounts.length}</div>
      <button onClick={() => setAccountId("manual-account")}>SetManual</button>
      <button onClick={() => void refreshAccounts()}>Refresh</button>
    </div>
  );
}

describe("AccountContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads accounts on mount and selects first account by default", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        jsonResponse([
          { id: "acc-1", name: "Main" },
          { id: "acc-2", name: "Ops" },
        ]),
      ),
    );

    render(
      <AccountProvider>
        <AccountContextProbe />
      </AccountProvider>,
    );

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/accounts");
      expect(screen.getByTestId("account-id")).toHaveTextContent("acc-1");
      expect(screen.getByTestId("account-count")).toHaveTextContent("2");
    });
  });

  it("supports manual account selection and refresh", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => jsonResponse([{ id: "acc-1", name: "Main" }]))
      .mockImplementationOnce(() => jsonResponse([], false));

    vi.stubGlobal("fetch", fetchMock);

    render(
      <AccountProvider>
        <AccountContextProbe />
      </AccountProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("account-id")).toHaveTextContent("acc-1");
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "SetManual" }));
    expect(screen.getByTestId("account-id")).toHaveTextContent("manual-account");

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("account-id")).toHaveTextContent("manual-account");
  });
});
