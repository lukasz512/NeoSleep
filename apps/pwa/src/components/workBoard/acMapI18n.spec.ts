import { describe, it, expect } from "vitest";
import en from "../../../../../packages/i18n/en.json";
import pl from "../../../../../packages/i18n/pl.json";
import mx from "../../../../../packages/i18n/mx.json";

const keysOf = (messages: Record<string, unknown>): string[] =>
  Object.keys(messages).filter((k) => k.startsWith("workBoard.acMap.")).sort();

describe("AC map copy", () => {
  it("@CORE-329 AC8 every workBoard.acMap key exists in en, pl and mx with a non-empty value", () => {
    const enKeys = keysOf(en as Record<string, unknown>);
    expect(enKeys.length).toBeGreaterThan(0);
    expect(keysOf(pl as Record<string, unknown>)).toEqual(enKeys);
    expect(keysOf(mx as Record<string, unknown>)).toEqual(enKeys);
    for (const messages of [en, pl, mx] as Record<string, unknown>[]) {
      for (const key of enKeys) expect(String(messages[key] ?? "").trim()).not.toBe("");
    }
  });
});
