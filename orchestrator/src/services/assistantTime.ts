const formatParts = (date: Date, timeZone: string) => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });

  const parts = formatter.formatToParts(date);
  const take = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";

  return {
    year: Number(take("year")),
    month: Number(take("month")),
    day: Number(take("day")),
    weekday: take("weekday"),
  };
};

const toIsoDate = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const shiftTimezoneDate = (
  date: Date,
  timeZone: string,
  dayOffset: number,
) => {
  const parts = formatParts(date, timeZone);
  const seed = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  seed.setUTCDate(seed.getUTCDate() + dayOffset);
  return toIsoDate(seed.getUTCFullYear(), seed.getUTCMonth() + 1, seed.getUTCDate());
};

export const getMonthBucket = (date: Date, timeZone: string): string => {
  const parts = formatParts(date, timeZone);
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-01`;
};

export const weekdaysForThisWeek = (date: Date, timeZone: string): string[] => {
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  const parts = formatParts(date, timeZone);
  const weekday = weekdayMap[parts.weekday] ?? 1;

  const utcSeed = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const mondayUtc = new Date(utcSeed);
  mondayUtc.setUTCDate(utcSeed.getUTCDate() - (weekday - 1));

  const result: string[] = [];
  for (let index = 0; index < 5; index += 1) {
    const candidate = new Date(mondayUtc);
    candidate.setUTCDate(mondayUtc.getUTCDate() + index);
    result.push(toIsoDate(candidate.getUTCFullYear(), candidate.getUTCMonth() + 1, candidate.getUTCDate()));
  }

  return result;
};

const parseMonthName = (value: string): number | null => {
  const normalized = value.toLowerCase().replace(/[^\p{L}]/gu, "");
  const monthMap: Array<{ month: number; aliases: string[] }> = [
    { month: 1, aliases: ["jan", "january", "\u044f\u043d\u0432", "\u044f\u043d\u0432\u0430\u0440"] },
    { month: 2, aliases: ["feb", "february", "\u0444\u0435\u0432", "\u0444\u0435\u0432\u0440\u0430\u043b"] },
    { month: 3, aliases: ["mar", "march", "\u043c\u0430\u0440", "\u043c\u0430\u0440\u0442"] },
    { month: 4, aliases: ["apr", "april", "\u0430\u043f\u0440", "\u0430\u043f\u0440\u0435\u043b"] },
    { month: 5, aliases: ["may", "\u043c\u0430\u0439"] },
    { month: 6, aliases: ["jun", "june", "\u0438\u044e\u043d"] },
    { month: 7, aliases: ["jul", "july", "\u0438\u044e\u043b"] },
    { month: 8, aliases: ["aug", "august", "\u0430\u0432\u0433"] },
    { month: 9, aliases: ["sep", "sept", "september", "\u0441\u0435\u043d"] },
    { month: 10, aliases: ["oct", "october", "\u043e\u043a\u0442"] },
    { month: 11, aliases: ["nov", "november", "\u043d\u043e\u044f"] },
    { month: 12, aliases: ["dec", "december", "\u0434\u0435\u043a"] },
  ];

  const match = monthMap.find((entry) => entry.aliases.some((alias) => normalized.startsWith(alias)));
  return match?.month ?? null;
};

export const resolveDateWithoutYear = (raw: string, now: Date, timeZone: string): string | null => {
  const trimmed = raw.trim();
  const keyword = trimmed.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  if (["today", "tod", "сегодня"].includes(keyword)) {
    return shiftTimezoneDate(now, timeZone, 0);
  }

  if (["tomorrow", "tmr", "завтра"].includes(keyword)) {
    return shiftTimezoneDate(now, timeZone, 1);
  }

  if (["yesterday", "вчера"].includes(keyword)) {
    return shiftTimezoneDate(now, timeZone, -1);
  }

  const explicitIso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (explicitIso) {
    return `${explicitIso[1]}-${explicitIso[2]}-${explicitIso[3]}`;
  }

  const dots = trimmed.match(/^(\d{1,2})[./-](\d{1,2})$/);
  if (dots) {
    const left = Number(dots[1]);
    const right = Number(dots[2]);

    let day = left;
    let month = right;

    if (left <= 12 && right > 12) {
      month = left;
      day = right;
    }

    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const nowParts = formatParts(now, timeZone);
      const year = month >= nowParts.month ? nowParts.year : nowParts.year + 1;
      return toIsoDate(year, month, day);
    }
  }

  const monthText = trimmed.match(/^(\d{1,2})\s+([\p{L}.-]+)/u);
  if (monthText) {
    const day = Number(monthText[1]);
    const month = parseMonthName(monthText[2]);
    if (day >= 1 && day <= 31 && month) {
      const nowParts = formatParts(now, timeZone);
      const year = month >= nowParts.month ? nowParts.year : nowParts.year + 1;
      return toIsoDate(year, month, day);
    }
  }

  return null;
};

export const dateRangeWeekdays = (startDate: string, endDate: string): string[] => {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return [];
  }

  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  const dates: string[] = [];

  const cursor = new Date(from);
  while (cursor <= to) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(toIsoDate(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate()));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
};
