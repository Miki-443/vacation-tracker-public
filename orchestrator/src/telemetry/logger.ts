import pino from "pino";

import { env } from "../config/env.js";

export const logger = pino({
  level: env.ORCHESTRATOR_LOG_LEVEL,
  base: {
    service: "vacation-tracker-orchestrator",
    env: env.ORCHESTRATOR_ENV,
  },
});

