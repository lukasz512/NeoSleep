import { describe, it, expect } from "vitest";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import dentamedEn from "@i18n/tenants/dentamed/en.json";
import dentamedPl from "@i18n/tenants/dentamed/pl.json";

// CORE-303: a bare "@" (e.g. in an email address) is parsed by the vue-i18n
// compiler as a linked message and throws INVALID_LINKED_FORMAT (code 10) at
// render time. Compile every message once so such a value fails CI instead.

type Tree = { [key: string]: unknown };
type Catalog = Record<string, string>;

function leafKeys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") return [path];
    if (v !== null && typeof v === "object") return leafKeys(v as Tree, path);
    return [];
  });
}

function compileErrors(locale: string, messages: Catalog): string[] {
  const byLocale: Record<string, Catalog> = { [locale]: messages };
  const i18n = createI18n<false>({
    legacy: false,
    locale,
    messages: byLocale,
    missingWarn: false,
    fallbackWarn: false,
  });
  const failed: string[] = [];
  for (const key of leafKeys(messages)) {
    try {
      i18n.global.t(key);
    } catch (err) {
      failed.push(`${locale}:${key} -> ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return failed;
}

const catalogs: Array<[string, Catalog]> = [
  ["en", en],
  ["pl", pl],
  ["mx", mx],
  ["en", dentamedEn],
  ["pl", dentamedPl],
];

describe("i18n messages compile (CORE-303)", () => {
  it.each(catalogs.map(([locale, msgs], i) => [`${locale}#${i}`, locale, msgs] as const))(
    "%s has no message the vue-i18n compiler rejects",
    (_label, locale, msgs) => {
      expect(compileErrors(locale, msgs)).toEqual([]);
    },
  );
});
