// CORE-419: a hook command that starts with a relative path fails with exit 127 when the
// session cwd is a subfolder, and exit 127 does not block, so the guard silently never runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const settings = JSON.parse(readFileSync(new URL("../../.claude/settings.json", import.meta.url), "utf8"));

const commands = Object.values(settings.hooks ?? {})
  .flat()
  .flatMap((entry) => entry.hooks ?? [])
  .filter((h) => h.type === "command")
  .map((h) => h.command);

test("@CORE-419 AC1 every hook command is anchored on CLAUDE_PROJECT_DIR", () => {
  assert.ok(commands.length > 0);
  for (const c of commands) {
    assert.match(c, /"\$CLAUDE_PROJECT_DIR"\/\.claude\/hooks\//, `relative hook path: ${c}`);
  }
});
