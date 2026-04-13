import { describe, expect, it } from "vitest";

import { incomingEventSchema } from "../../src/contracts/events.js";

describe("events contracts", () => {
  it("applies defaults for channel type, message text, and mentions", () => {
    const payload = incomingEventSchema.parse({
      id: "evt-1",
      source: "webchat",
      channel: {
        id: "channel-1",
      },
      actor: {
        id: "user-1",
      },
      message: {
        id: "msg-1",
      },
    });

    expect(payload.channel.type).toBe("channel");
    expect(payload.message.text).toBe("");
    expect(payload.message.mentions).toEqual([]);
  });

  it("rejects payloads with unsupported source", () => {
    expect(() =>
      incomingEventSchema.parse({
        id: "evt-1",
        source: "unknown",
        channel: { id: "channel-1" },
        actor: { id: "user-1" },
        message: { id: "msg-1" },
      }),
    ).toThrow();
  });
});

