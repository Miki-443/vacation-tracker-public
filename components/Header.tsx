// components/Header.tsx
"use client";
import React from "react";
import { useAccount } from "@/contexts/AccountContext";

export default function Header() {
  const { accountId, setAccountId, accounts, refreshAccounts } = useAccount();

  async function createAccount() {
    const name = prompt("Имя нового аккаунта", "New Account");
    if (!name) return;
    try {
      await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      await refreshAccounts();
    } catch (e) {
      console.error(e);
      alert("Не удалось создать аккаунт");
    }
  }

  return (
    <header className="header">
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div className="logo">Vacation Tracker</div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <select
          value={accountId ?? ""}
          onChange={(e) => setAccountId(e.target.value)}
          style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--border)" }}
        >
          <option value="">— выбрать аккаунт —</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button className="btn" onClick={createAccount} title="Создать аккаунт">
          +
        </button>
      </div>
    </header>
  );
}
