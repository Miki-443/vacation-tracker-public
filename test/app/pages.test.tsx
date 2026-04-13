import { render, screen } from "@testing-library/react";
import HomePage from "@/app/page";
import MobilePage from "@/app/mobile/page";

describe("app pages", () => {
  it("renders desktop figma iframe on home page", () => {
    render(<HomePage />);

    const iframe = screen.getByTitle("Vacation Tracker Figma Preview");
    expect(iframe).toHaveAttribute("src", "/figma/index.html");
  });

  it("renders mobile figma iframe on mobile page", () => {
    render(<MobilePage />);

    const iframe = screen.getByTitle("Vacation Tracker Mobile Preview");
    expect(iframe).toHaveAttribute("src", "/figma-mobile/index.html");
  });
});
