import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// The card's keyboard behavior needs a real browser (e2e/phone-a11y.spec.ts); this pins the markup.
describe("AppEntityList card accessibility", () => {
  const vue = readFileSync(path.resolve(__dirname, "AppEntityList.vue"), "utf-8");

  it("@CORE-562 AC1 the card title is a native button when it opens a record, so Enter and Space work", () => {
    expect(vue).toContain(`:is="heroKey(item) ? 'button' : 'div'"`);
    expect(vue).toContain(`:disabled="heroKey(item) && isOtherItemLoading(item) ? true : undefined"`);
  });
});
