import { render, screen } from "@testing-library/react";
import Reports from "@/components/Reports";

describe("Reports", () => {
  it("renders filters and action buttons", () => {
    const { container } = render(<Reports />);

    expect(container.querySelectorAll('input[type="date"]')).toHaveLength(2);
    expect(screen.getAllByRole("combobox")).toHaveLength(2);

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveClass("btn");
    expect(buttons[1]).toHaveClass("btn", "secondary");
  });
});
