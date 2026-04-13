// components/Reports.tsx
"use client";
import React from "react";

export default function Reports() {
  return (
    <div className="reports">
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <input type="date" />
        <input type="date" />
        <select><option>Включить статусы</option></select>
        <select><option>Включить теги</option></select>
        <button className="btn">Сформировать</button>
        <button className="btn secondary">Экспорт</button>
      </div>

      <div style={{ minHeight: 120 }}>
        <p className="small">Здесь будет таблица отчёта — сводные суммы по выбранным фильтрам.</p>
      </div>
    </div>
  );
}
