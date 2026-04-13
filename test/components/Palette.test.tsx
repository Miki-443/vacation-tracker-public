import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Palette from "@/components/Palette";

const useAccountMock = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/AccountContext", () => ({
  useAccount: useAccountMock,
}));

const jsonResponse = (data: unknown) =>
  Promise.resolve({
    ok: true,
    json: async () => data,
  } as Response);

describe("Palette", () => {
  beforeEach(() => {
    useAccountMock.mockReset();
    useAccountMock.mockReturnValue({ accountId: "company-1" });
    vi.clearAllMocks();
  });

  it("loads statuses for selected account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => jsonResponse([{ id: "st-1", name: "Vacation", color: "#1e90ff" }])),
    );

    render(<Palette />);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/statuses?account_id=company-1");
    });

    expect(await screen.findByText("Vacation")).toBeInTheDocument();
  });

  it("switches active tool button classes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => jsonResponse([])));

    render(<Palette />);
    const user = userEvent.setup();

    const buttons = await screen.findAllByRole("button");
    const brushButton = buttons[0];
    const eraserButton = buttons[1];

    expect(brushButton.className).not.toContain("secondary");
    expect(eraserButton.className).toContain("secondary");

    await user.click(eraserButton);

    expect(brushButton.className).toContain("secondary");
    expect(eraserButton.className).not.toContain("secondary");
  });

  it("creates status and refreshes list", async () => {
    vi.stubGlobal("fetch", vi.fn());
    vi.mocked(fetch)
      .mockImplementationOnce(() => jsonResponse([]))
      .mockImplementationOnce(() => jsonResponse({ id: "st-2" }))
      .mockImplementationOnce(() =>
        jsonResponse([{ id: "st-2", name: "Holiday", color: "#123456", emoji: null }]),
      );

    const promptSpy = vi.spyOn(window, "prompt");
    promptSpy.mockReturnValueOnce("Holiday").mockReturnValueOnce("#123456");

    render(<Palette />);
    const user = userEvent.setup();

    const buttons = await screen.findAllByRole("button");
    const createButton = buttons[4];
    await user.click(createButton);

    await waitFor(() => {
      expect(fetch).toHaveBeenNthCalledWith(
        2,
        "/api/statuses",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account_id: "company-1",
            name: "Holiday",
            color: "#123456",
          }),
        }),
      );
    });

    expect(await screen.findByText("Holiday")).toBeInTheDocument();
  });
});
