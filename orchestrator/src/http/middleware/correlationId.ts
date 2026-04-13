import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export const correlationIdMiddleware = (request: Request, response: Response, next: NextFunction) => {
  const headerCorrelationId = request.header("x-correlation-id");
  const correlationId = headerCorrelationId && headerCorrelationId.trim().length > 0 ? headerCorrelationId : randomUUID();
  request.context = { correlationId };
  response.setHeader("x-correlation-id", correlationId);
  next();
};

