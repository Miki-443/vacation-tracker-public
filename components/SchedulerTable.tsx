// components/SchedulerTable.tsx
import React, { useState } from "react";

export interface SchedulerTableProps {
  accountId: string;
  employees: { id: string; name: string }[];
  statuses: { id: string; name: string; color?: string }[];
  dayOffs: { employee_id: string; date: string; status_id: string | null }[];
}

export default function SchedulerTable({
  accountId,
  employees,
  statuses,
  dayOffs,
}: SchedulerTableProps) {
  const [scrollLeft, setScrollLeft] = useState(0);

  // Предположим, что дни месяца фиксируем на 31
  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  // dayOffMap: employee_id -> date -> status_id
  const dayOffMap: Record<string, Record<number, string | null>> = {};
  employees.forEach((emp) => {
    dayOffMap[emp.id] = {};
  });
  dayOffs.forEach((d) => {
    const day = new Date(d.date).getDate();
    if (!dayOffMap[d.employee_id]) dayOffMap[d.employee_id] = {};
    dayOffMap[d.employee_id][day] = d.status_id;
  });

  return (
    <div
      style={{
        width: "90vw",
        height: "80vh",
        overflow: "hidden",
        border: "1px solid #ccc",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header дней */}
      <div
        style={{
          display: "flex",
          marginLeft: "150px", // место для колонок сотрудников
          overflowX: "auto",
        }}
        onScroll={(e) => setScrollLeft((e.target as HTMLDivElement).scrollLeft)}
      >
        {days.map((day) => (
          <div
            key={day}
            style={{
              minWidth: 60,
              padding: "4px",
              textAlign: "center",
              borderBottom: "1px solid #999",
              borderRight: "1px solid #ddd",
            }}
          >
            {day}
          </div>
        ))}
      </div>

      {/* Таблица */}
      <div
        style={{
          display: "flex",
          flex: 1,
          overflowY: "auto",
        }}
      >
        {/* Колонка сотрудников */}
        <div style={{ width: 150, borderRight: "1px solid #ccc" }}>
          {employees.map((emp) => (
            <div
              key={emp.id}
              style={{
                height: 40,
                borderBottom: "1px solid #eee",
                display: "flex",
                alignItems: "center",
                paddingLeft: 4,
              }}
            >
              {emp.name}
            </div>
          ))}
        </div>

        {/* Секция дней с горизонтальной прокруткой */}
        <div
          style={{
            overflowX: "auto",
            flex: 1,
          }}
        >
          {employees.map((emp) => (
            <div
              key={emp.id}
              style={{ display: "flex", height: 40, borderBottom: "1px solid #eee" }}
            >
              {days.map((day) => {
                const statusId = dayOffMap[emp.id][day];
                const status = statuses.find((s) => s.id === statusId);
                return (
                  <div
                    key={day}
                    style={{
                      minWidth: 60,
                      borderRight: "1px solid #ddd",
                      backgroundColor: status?.color || "transparent",
                      textAlign: "center",
                      lineHeight: "40px",
                    }}
                  >
                    {status ? status.name : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
