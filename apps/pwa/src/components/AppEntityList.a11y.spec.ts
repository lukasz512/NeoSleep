import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// The card's keyboard behavior needs a real browser (e2e/phone-a11y.spec.ts); this pins the markup.
describe("AppEntityList card accessibility", () => {
  const vue = readFileSync(path.resolve(__dirname, "AppEntityList.vue"), "utf-8");

  it("@CORE-562 AC1 the card title is a native button, so Enter and Space open the record", () => {
    expect(vue).toMatch(/<button\s+type="button"\s+class="text-body-large font-weight-medium app-entity-list__card-title"/);
  });
});
