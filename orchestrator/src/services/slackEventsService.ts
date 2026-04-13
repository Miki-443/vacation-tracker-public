import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "../config/env.js";
import {
  isSlackEventCallbackPayload,
  isSlackUrlVerificationPayload,
  parseSlackEventCallbackPayload,
  parseSlackUrlVerificationPayload,
  type SlackEventPayload,
} from "../contracts/slack.js";
import type { IncomingEvent } from "../contracts/events.js";
import { logger } from "../telemetry/logger.js";
import type { IngressService } from "./ingressService.js";

type HandleSlackPayloadResult =
  | {
      kind: "challenge";
      challenge: string;
    }
  | {
      kind: "event";
      accepted: boolean;
      duplicated: boolean;
      runId?: string;
      reason?: string;
    }
  | {
      kind: "ignored";
      reason: string;
    };

type VerifySlackSignatureInput = {
  rawBody: string;
  signature: string | undefined;
  timestamp: string | undefined;
};

const SIGNATURE_MAX_AGE_SECONDS = 60 * 5;

export class SlackEventsService {
  constructor(private readonly ingressService: IngressService) {}

  verifySignature(input: VerifySlackSignatureInput): boolean {
    if (!env.SLACK_SIGNING_SECRET) {
      logger.warn("SLACK_SIGNING_SECRET is not configured; skipping Slack signature verification");
      return true;
    }

    if (!input.signature || !input.timestamp) {
      return false;
    }

    const timestampMs = Number(input.timestamp) * 1000;
    if (!Number.isFinite(timestampMs)) {
      return false;
    }

    const ageSeconds = Math.abs(Date.now() - timestampMs) / 1000;
    if (ageSeconds > SIGNATURE_MAX_AGE_SECONDS) {
      return false;
    }

    const baseString = `v0:${input.timestamp}:${input.rawBody}`;
    const expected = `v0=${createHmac("sha256", env.SLACK_SIGNING_SECRET).update(baseString).digest("hex")}`;
    const receivedBuffer = Buffer.from(input.signature);
    const expectedBuffer = Buffer.from(expected);

    if (receivedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(receivedBuffer, expectedBuffer);
  }

  async handlePayload(payload: unknown, correlationId: string): Promise<HandleSlackPayloadResult> {
    if (isSlackUrlVerificationPayload(payload)) {
      const parsed = parseSlackUrlVerificationPayload(payload);
      return {
        kind: "challenge",
        challenge: parsed.challenge,
      };
    }

    if (!isSlackEventCallbackPayload(payload)) {
      return {
        kind: "ignored",
        reason: "Unsupported Slack payload.",
      };
    }

    const parsed = parseSlackEventCallbackPayload(payload);
    const normalizedEvent = this.normalizeEvent(parsed.event_id, parsed.event, parsed.team_id);
    if (!normalizedEvent) {
      return {
        kind: "ignored",
        reason: "Unsupported Slack event type.",
      };
    }

    const result = await this.ingressService.handleEvent({
      event: normalizedEvent,
      idempotencyKey: `slack-event:${parsed.event_id}`,
      correlationId,
    });

    return {
      kind: "event",
      accepted: result.accepted,
      duplicated: result.duplicated,
      runId: result.runId,
      reason: result.reason,
    };
  }

  private normalizeEvent(eventId: string, event: SlackEventPayload, teamId: string | undefined): IncomingEvent | null {
    if (event.subtype && event.subtype !== "thread_broadcast") {
      return null;
    }

    if (event.type !== "app_mention" && event.type !== "message") {
      return null;
    }

    if (!event.channel) {
      return null;
    }

    const ts = event.event_ts ?? event.ts;
    const occurredAt = this.toIsoOrNow(ts);
    const actorId = event.user ?? event.bot_id ?? "unknown";
    const actorPrefix = event.user ? "slack-user" : "slack-bot";

    return {
      id: `slack:${eventId}`,
      source: "slack",
      occurredAt,
      channel: {
        id: event.channel,
        type: event.channel_type ?? "channel",
        threadId: event.thread_ts ?? event.ts ?? event.channel,
      },
      actor: {
        id: String(actorId),
        displayName: `${actorPrefix}:${actorId}`,
      },
      message: {
        id: event.ts ?? eventId,
        text: event.text ?? "",
        mentions: event.type === "app_mention" ? [{ value: env.ORCHESTRATOR_ASSISTANT_HANDLE, kind: "direct_mention" }] : [],
        metadata: {
          slackEventType: event.type,
          slackSubtype: event.subtype ?? null,
        },
      },
      metadata: {
        eventId,
        teamId: teamId ?? null,
      },
    };
  }

  private toIsoOrNow(value: string | undefined): string {
    if (!value) {
      return new Date().toISOString();
    }
    const seconds = Number(value.split(".")[0]);
    if (!Number.isFinite(seconds)) {
      return new Date().toISOString();
    }
    return new Date(seconds * 1000).toISOString();
  }
}
