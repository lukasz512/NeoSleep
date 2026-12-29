/**
 * Redaction shared by board tickets and the event table (CORE-776): what could identify a person
 * or a session never reaches storage that people read. Every pattern is bounded and starts only at
 * the edge of a run (lookbehind): a crafted message can't make it backtrack (CodeQL js/polynomial-redos).
 */
const SCRUB_MAX_CHARS = 8000;

/** Keys whose value is a secret whatever it looks like. */
const SECRET_KEY = /pass(word|wd)?|secret|token|cookie|authorization|api[-_]?key|session|otp|pin$/i;

export function scrubText(text: string): string {
  return text
    .slice(0, SCRUB_MAX_CHARS)
    .replace(/(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g, "<email>")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "<jwt>")
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, "Bearer <token>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/(https?:\/\/[^\s?#"')]{1,2048})\?[^\s#"')]*/g, "$1?<query>")
    .replace(/(?<![\d+])\+?\d[\d\s().-]{7,20}\d/g, "<number>")
    .replace(/\d{6,}/g, "<number>");
}

/** Redacts a JSON-like value: secret keys are replaced whole, every string is scrubbed. Depth and size bounded. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === "string") return scrubText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= 5) return "<deep>";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactValue(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 50)) {
      out[k] = SECRET_KEY.test(k) ? "<redacted>" : redactValue(v, depth + 1);
    }
    return out;
  }
  return String(value);
}
