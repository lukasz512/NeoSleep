// The optional live demo of the change page (CORE-693). Run: node --test .claude/skills/ship-artifact/live.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { liveSlots, partsOfPage, scopeCss, validateLive } from "./live.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

test("@CORE-693 no live block leaves the slots empty", () => {
  assert.deepEqual(liveSlots({}), { LIVE: "", LIVE_CSS: "", LIVE_SCRIPT: "", capabilities: null });
});

test("@CORE-693 a live block fills html, scoped css, the script and the capabilities", () => {
  const s = liveSlots({ live: { title: "Try it", html: "<button id=b>Go</button>", css: ":root{--a:1}body{margin:0}.x{color:red}", script: "document.title='x'", capabilities: { sample: {} } } });
  assert.match(s.LIVE, /<h2>Try it<\/h2><div class="live-demo"><button id=b>/);
  assert.match(s.LIVE_CSS, /^@scope \(\.live-demo\) \{/);
  assert.match(s.LIVE_CSS, /:scope\{--a:1\}:scope\{margin:0\}\.x\{color:red\}/);
  assert.equal(s.LIVE_SCRIPT, "<script>\ndocument.title='x'\n</script>");
  assert.deepEqual(s.capabilities, { sample: {} });
});

test("@CORE-693 a module script is kept a module; a script that would close the tag is refused", () => {
  assert.match(liveSlots({ live: { html: "<i></i>", script: "import x from 'y'" } }).LIVE_SCRIPT, /^<script type="module">/);
  assert.throws(() => liveSlots({ live: { html: "<i></i>", script: "a</script><b>" } }), /must not contain/);
  assert.deepEqual(validateLive({}), ["live needs html or file"]);
});

test("@CORE-693 a whole demo page is cut into css, body and script", () => {
  const p = partsOfPage('<html><head><title>T</title><style>b{}</style></head><body><main><h1>Hi</h1></main><script type="module">go()</script></body></html>');
  assert.deepEqual(p, { html: "<h1>Hi</h1>", css: "b{}", script: "go()" });
  assert.equal(scopeCss(""), "");
});

test("@CORE-693 the template carries the three slots and the built-by marker the guard looks for", () => {
  const t = readFileSync(join(HERE, "template.html"), "utf-8");
  for (const slot of ["{{LIVE}}", "{{LIVE_CSS}}", "{{LIVE_SCRIPT}}"]) assert.ok(t.includes(slot), slot);
  assert.ok(t.slice(0, 4096).includes("<!-- built-by: skill-template -->"));
});
