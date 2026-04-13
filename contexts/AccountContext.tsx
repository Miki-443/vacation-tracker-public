// contexts/AccountContext.tsx
"use client";
import React, { createContext, useContext, useEffect, useState } from "react";

type Account = { id: string; name: string };

type Ctx = {
  accountId: string | null;
  setAccountId: (id: string) => void;
  accounts: Account[];
  refreshAccounts: () => Promise<void>;
};

const AccountContext = createContext<Ctx | undefined>(undefined);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [accountId, setAccountIdState] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);

  async function refreshAccounts() {
    try {
      const res = await fetch("/api/accounts");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setAccounts(data);
        if (!accountId && data.length > 0) setAccountIdState(data[0].id);
      }
    } catch (e) {
      console.error("refreshAccounts", e);
    }
  }

  useEffect(() => {
    refreshAccounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAccountId = (id: string) => {
    setAccountIdState(id);
  };

  return (
    <AccountContext.Provider value={{ accountId, setAccountId, accounts, refreshAccounts }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside AccountProvider");
  return ctx;
}
