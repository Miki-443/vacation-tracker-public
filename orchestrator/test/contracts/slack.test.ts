import { describe, expect, it } from "vitest";

import {
  isSlackEventCallbackPayload,
  isSlackUrlVerificationPayload,
  parseSlackEventCallbackPayload,
  parseSlackUrlVerificationPayload,
} from "../../src/contracts/slack.js";

describe("slack contracts", () => {
  it("detects and parses url verification payload", () => {
    const payload = {
      type: "url_verification",
      challenge: "challenge-token",
    };

    expect(isSlackUrlVerificationPayload(payload)).toBe(true);
    expect(parseSlackUrlVerificationPayload(payload).challenge).toBe("challenge-token");
  });

  it("detects event callback payload", () => {
    const payload = {
      type: "event_callback",
      event_id: "Ev123",
      event: {
        type: "message",
        channel: "C123",
      },
    };

    expect(isSlackEventCallbackPayload(payload)).toBe(true);
    expect(parseSlackEventCallbackPayload(payload).event.type).toBe("message");
  });

  it("returns false for malformed payloads", () => {
    expect(isSlackUrlVerificationPayload({ type: "url_verification" })).toBe(false);
    expect(isSlackEventCallbackPayload({ type: "event_callback" })).toBe(false);
  });
});

