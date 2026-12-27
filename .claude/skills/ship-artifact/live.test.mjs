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
  assert.ok(s.LIVE_SCRIPT.endsWith("<script>\ndocument.title='x'\n</script>"));
  assert.deepEqual(s.capabilities, { sample: {} });
});

test("@CORE-693 a module script is kept a module; a script that would close the tag is refused", () => {
  assert.match(liveSlots({ live: { html: "<i></i>", script: "import x from 'y'" } }).LIVE_SCRIPT, /<script type="module">/);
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

test("@CORE-693 a script with top-level await is a module (a classic script dies on it and the chips never appear)", () => {
  assert.match(liveSlots({ live: { html: "<i></i>", script: "const d = await claude.use('dictation')" } }).LIVE_SCRIPT, /<script type="module">/);
  assert.doesNotMatch(liveSlots({ live: { html: "<i></i>", script: "go()" } }).LIVE_SCRIPT, /type="module"/);
});

test("@CORE-693 :root inside @media is scoped to the demo box too, so the dark palette applies", () => {
  const out = scopeCss("@media(prefers-color-scheme:dark){:root{--a:2}}");
  assert.match(out, /\{:scope\{--a:2\}/);
  assert.doesNotMatch(out, /:root/);
});

test("@CORE-693 the page CSS keeps its generic rules out of the demo and gives it a container, table wrapper and chips", () => {
  const t = readFileSync(join(HERE, "template.html"), "utf-8");
  assert.match(t, /@scope \(main\) to \(\.live-demo\)\{/, "generic table/section rules stop at the demo");
  assert.match(t, /\.live-demo\{min-width:0;max-width:100%/, "container never wider than its column");
  assert.match(t, /\.live-table\{max-width:100%;overflow-x:auto/, "table scrolls inside its box");
  assert.match(t, /@media \(max-width:640px\)\{[\s\S]*\.live-table td\[data-label\]::before/, "rows stack as cards on a phone");
  assert.match(t, /\.live-demo :where\(\.chips\)\{display:flex;flex-wrap:wrap/, "chips wrap");
  assert.match(t, /min-height:44px/, "44px targets");
  assert.ok(t.indexOf("{{LIVE_CSS}}") > t.indexOf(".live-table"), "demo CSS comes last so it wins ties");
  assert.match(t, /\.brand \.chip\{/, "brand chip does not hit demo chips");
  assert.match(liveSlots({ live: { html: "<table></table>" } }).LIVE_SCRIPT, /live-table/, "tables get wrapped at load");
});
