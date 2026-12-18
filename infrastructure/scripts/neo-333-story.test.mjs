import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const story = readFileSync(new URL("../../docs/stories/neo-333-patient-night-snore-tracking.md", import.meta.url), "utf8");

test("@NEO-333 AC1 the story records the final prototype decisions and the development brief", () => {
  assert.match(story, /## Iterations 9-13/);
  assert.match(story, /### Development brief/);
});

test("@NEO-333 AC2 the open spare-device ordering question stays visible in the story", () => {
  assert.match(story, /spare device/i);
});

test("@NEO-333 AC3 the story names the patient app's sign-in slice, proven by the real-backend e2e", () => {
  assert.match(story, /opens at \/p behind its own sign-in/);
});
