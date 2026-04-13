// @vitest-environment node

import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const makeRequest = (url: string, host: string, userAgent = "Mozilla/5.0") =>
  new NextRequest(url, {
    headers: {
      host,
      "user-agent": userAgent,
    },
  });

describe("middleware", () => {
  it("passes through non-root paths", () => {
    const response = middleware(
      makeRequest("https://minimal-timeoff.online/dashboard", "minimal-timeoff.online"),
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("redirects mobile traffic from apex host to mobile host", () => {
    const response = middleware(
      makeRequest("https://minimal-timeoff.online/", "minimal-timeoff.online", "iPhone"),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://m.minimal-timeoff.online/");
  });

  it("redirects www host to apex host", () => {
    const response = middleware(
      makeRequest("https://www.minimal-timeoff.online/", "www.minimal-timeoff.online"),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://minimal-timeoff.online/");
  });

  it("rewrites mobile host root requests to /mobile", () => {
    const response = middleware(
      makeRequest("https://m.minimal-timeoff.online/", "m.minimal-timeoff.online"),
    );

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://m.minimal-timeoff.online/mobile",
    );
  });

  it("passes through desktop traffic on apex root", () => {
    const response = middleware(
      makeRequest("https://minimal-timeoff.online/", "minimal-timeoff.online"),
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
