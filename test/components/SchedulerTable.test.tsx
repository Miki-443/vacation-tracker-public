import { render, screen } from "@testing-library/react";
import SchedulerTable from "@/components/SchedulerTable";

describe("SchedulerTable", () => {
  it("renders employees, days and status labels in mapped cells", () => {
    render(
      <SchedulerTable
        accountId="company-1"
        employees={[
          { id: "emp-1", name: "Alice" },
          { id: "emp-2", name: "Bob" },
        ]}
        statuses={[
          { id: "st-vac", name: "Vacation", color: "#1e90ff" },
          { id: "st-sick", name: "Sick", color: "#ef4444" },
        ]}
        dayOffs={[
          { employee_id: "emp-1", date: "2026-02-02", status_id: "st-vac" },
          { employee_id: "emp-2", date: "2026-02-05", status_id: null },
        ]}
      />,
    );

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("31")).toBeInTheDocument();
    expect(screen.getByText("Vacation")).toBeInTheDocument();
    expect(screen.queryByText("Sick")).not.toBeInTheDocument();
  });
});
