import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string): string => readFileSync(join(here, rel), "utf8");

describe("email delivery log privacy surfaces (NEO-280)", () => {
  it("@NEO-280 AC10 the website privacy section s10 exists in en, pl and mx and states the 365-day retention", () => {
    for (const lang of ["en", "pl", "mx"]) {
      const json = JSON.parse(read(`../../../../packages/i18n/${lang}.json`)) as Record<string, string>;
      expect(json["website.privacy.s10.title"], `${lang} title`).toBeTruthy();
      expect(json["website.privacy.s10.body"], `${lang} body`).toContain("365");
      expect(json["website.privacy.s10.body"], `${lang} body`).toContain("{email}");
    }
  });

  it("@NEO-280 AC10 the PL and MX partner privacy notices mention the email log and its 365-day retention", () => {
    for (const file of ["partnerPrivacyNotice.pl.html", "partnerPrivacyNotice.mx.html"]) {
      expect(read(`../../scripts/seed-content/${file}`), file).toContain("365");
    }
  });
});
