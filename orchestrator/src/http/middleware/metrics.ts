import type { NextFunction, Request, Response } from "express";

import { httpRequestLatencyMs, httpRequestsTotal } from "../../telemetry/metrics.js";

export const metricsMiddleware = (request: Request, response: Response, next: NextFunction) => {
  const startedAt = Date.now();
  const route = request.route?.path ?? request.path;
  response.on("finish", () => {
    const status = String(response.statusCode);
    httpRequestsTotal.inc({
      method: request.method,
      route,
      status,
    });
    httpRequestLatencyMs.observe(
      {
        method: request.method,
        route,
      },
      Date.now() - startedAt,
    );
  });
  next();
};

