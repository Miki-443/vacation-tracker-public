import { CronExpressionParser } from "cron-parser";

export const computeNextRunAt = (cronExpr: string, timezone: string, fromDate = new Date()): string => {
  const expression = CronExpressionParser.parse(cronExpr, { currentDate: fromDate, tz: timezone });
  return expression.next().toDate().toISOString();
};
