// components/Palette.tsx
"use client";
import React, { useEffect, useState } from "react";
import type { Status } from "@/types";
import { useAccount } from "@/contexts/AccountContext";

export default function Palette() {
  const { accountId } = useAccount();
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [tool, setTool] = useState<"brush" | "eraser" | "fill" | "none">("brush");

  useEffect(() => {
    if (!accountId) return;
    fetch(`/api/statuses?account_id=${accountId}`)
      .then((r) => r.json())
      .then((d) => (Array.isArray(d) ? setStatuses(d) : setStatuses([])));
  }, [accountId]);

  async function createStatus() {
    const name = prompt("Название статуса", "New status");
    if (!name || !accountId) return;
    const color = prompt("Hex color", "#1e40af") || "#1e40af";
    await fetch("/api/statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ account_id: accountId, name, color }),
    });
    // обновим список
    fetch(`/api/statuses?account_id=${accountId}`)
      .then((r) => r.json())
      .then((d) => (Array.isArray(d) ? setStatuses(d) : setStatuses([])));
  }

  return (
    <div className="palette">
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button className={`btn ${tool === "brush" ? "" : "secondary"}`} onClick={() => setTool("brush")}>🎨</button>
        <button className={`btn ${tool === "eraser" ? "" : "secondary"}`} onClick={() => setTool("eraser")}>🧽</button>
        <button className={`btn ${tool === "fill" ? "" : "secondary"}`} onClick={() => setTool("fill")}>🪣</button>
        <button className={`btn ${tool === "none" ? "" : "secondary"}`} onClick={() => setTool("none")}>—</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }} className="small">
          <div>Статусы</div>
          <button className="btn small" onClick={createStatus}>+</button>
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          {statuses.map((s) => (
            <div key={s.id} style={{ padding: "6px 8px", borderRadius: 6, background: s.color || "#eee", color: "#fff", fontWeight: 600 }}>
              {s.emoji ? `${s.emoji} ` : ""}{s.name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
