import { describe, expect, it } from "vitest";

import {
  isTelegramUpdatePayload,
  parseTelegramUpdate,
} from "../../src/contracts/telegram.js";

describe("telegram contracts", () => {
  it("detects and parses update payload", () => {
    const payload = {
      update_id: 1001,
      message: {
        message_id: 10,
        date: 1_700_000_000,
        text: "hello",
        chat: {
          id: 99,
          type: "private",
        },
      },
    };

    expect(isTelegramUpdatePayload(payload)).toBe(true);
    expect(parseTelegramUpdate(payload).update_id).toBe(1001);
  });

  it("returns false for invalid payload", () => {
    expect(
      isTelegramUpdatePayload({
        update_id: "bad-id",
      }),
    ).toBe(false);
  });
});

