import { assistantConfirmDecisionSchema, type AssistantConfirmDecision } from "../contracts/assistant.js";

const CYRILLIC_TO_LATIN: Record<string, string> = {
  "\u0430": "a",
  "\u0431": "b",
  "\u0432": "v",
  "\u0433": "g",
  "\u0434": "d",
  "\u0435": "e",
  "\u0451": "e",
  "\u0436": "zh",
  "\u0437": "z",
  "\u0438": "i",
  "\u0439": "y",
  "\u043a": "k",
  "\u043b": "l",
  "\u043c": "m",
  "\u043d": "n",
  "\u043e": "o",
  "\u043f": "p",
  "\u0440": "r",
  "\u0441": "s",
  "\u0442": "t",
  "\u0443": "u",
  "\u0444": "f",
  "\u0445": "h",
  "\u0446": "ts",
  "\u0447": "ch",
  "\u0448": "sh",
  "\u0449": "sch",
  "\u044a": "",
  "\u044b": "y",
  "\u044c": "",
  "\u044d": "e",
  "\u044e": "yu",
  "\u044f": "ya",
};

const YES_WORDS = new Set([
  "yes",
  "y",
  "ok",
  "okay",
  "confirm",
  "confirmed",
  "\u0434\u0430",
  "\u0430\u0433\u0430",
  "\u043e\u043a",
  "\u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0430\u044e",
  "\u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044c",
]);

const NO_WORDS = new Set([
  "no",
  "n",
  "cancel",
  "cancelled",
  "\u043d\u0435\u0442",
  "\u043d\u0435",
  "\u043e\u0442\u043c\u0435\u043d\u0430",
  "\u043e\u0442\u043c\u0435\u043d\u0438\u0442\u044c",
  "\u043e\u0442\u043a\u043b\u043e\u043d\u044f\u044e",
]);

const transliterateCyrillicToLatin = (input: string) =>
  Array.from(input)
    .map((char) => CYRILLIC_TO_LATIN[char] ?? char)
    .join("");

export const normalizeText = (input: string) =>
  input
    .toLowerCase()
    .replace(/[@#]/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const normalizedVariants = (input: string) => {
  const base = normalizeText(input);
  const transliterated = normalizeText(transliterateCyrillicToLatin(base));
  if (!transliterated || transliterated === base) {
    return [base];
  }
  return [base, transliterated];
};

const levenshteinDistance = (left: string, right: string): number => {
  if (left === right) {
    return 0;
  }
  if (left.length === 0) {
    return right.length;
  }
  if (right.length === 0) {
    return left.length;
  }

  const matrix = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));

  for (let i = 0; i <= left.length; i += 1) {
    matrix[i][0] = i;
  }
  for (let j = 0; j <= right.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost,
      );
    }
  }

  return matrix[left.length][right.length];
};

const scorePair = (query: string, candidate: string) => {
  if (!query || !candidate) {
    return 0;
  }
  if (query === candidate) {
    return 1;
  }
  if (candidate.includes(query) || query.includes(candidate)) {
    const minLen = Math.min(query.length, candidate.length);
    const maxLen = Math.max(query.length, candidate.length);
    return 0.75 + (minLen / maxLen) * 0.2;
  }
  const distance = levenshteinDistance(query, candidate);
  return Math.max(0, 1 - distance / Math.max(query.length, candidate.length));
};

export const fuzzyScore = (queryRaw: string, candidateRaw: string) => {
  const queryVariants = normalizedVariants(queryRaw);
  const candidateVariants = normalizedVariants(candidateRaw);
  let score = 0;
  for (const query of queryVariants) {
    for (const candidate of candidateVariants) {
      score = Math.max(score, scorePair(query, candidate));
    }
  }
  return score;
};

export const detectLanguage = (text: string): string => {
  if (/[\u0400-\u04FF]/.test(text)) {
    return "ru";
  }
  return "en";
};

const stripMentions = (input: string) =>
  input
    .replace(/<@[^>\s]+>/g, " ")
    .replace(/@[^\s]+/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

export const parseConfirmDecision = (text: string): AssistantConfirmDecision => {
  const raw = stripMentions(text).toLowerCase().trim();
  if (!raw) {
    return assistantConfirmDecisionSchema.parse("unknown");
  }

  const token = raw.split(/\s+/)[0] ?? "";
  if (YES_WORDS.has(token)) {
    return assistantConfirmDecisionSchema.parse("yes");
  }
  if (NO_WORDS.has(token)) {
    return assistantConfirmDecisionSchema.parse("no");
  }
  return assistantConfirmDecisionSchema.parse("unknown");
};
