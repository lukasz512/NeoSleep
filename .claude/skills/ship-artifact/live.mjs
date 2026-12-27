// A live demo inside the change page (CORE-693): an optional `live` block in the content JSON.
// The page still comes from template.html, so it keeps the built-by marker, the brand header and the
// 3 links (pre-tool-artifact-guard.sh is untouched); the demo only fills three extra slots.
//
//   "live": { "title": "...", "html": "<div>..</div>", "css": ".x{}", "script": "...", "capabilities": {"sample":{}} }
//   "live": { "file": "demo.html", "title": "...", "capabilities": {...} }   // html/css/script cut from a page
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The style, body markup and script of a hand-built demo page. */
export function partsOfPage(html) {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const script = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
  const body = (/<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html.replace(/<head[\s\S]*?<\/head>/i, "").replace(/<title>[\s\S]*?<\/title>/i, ""))
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/?main[^>]*>/gi, "")
    .trim();
  return { html: body, css: css.trim(), script: script.trim() };
}

/** Keeps the demo's rules inside its own box: `:root`/`body`/`html` become the box itself. */
export function scopeCss(css) {
  if (!css.trim()) return "";
  const inner = css.replace(/(^|[{},\s])(?::root|html|body)(?=\s*[{,])/g, "$1:scope");
  return `@scope (.live-demo) {\n${inner}\n}`;
}

export function validateLive(live) {
  const problems = [];
  if (!live || typeof live !== "object") return ["live must be an object"];
  if (!live.file && !live.html) problems.push("live needs html or file");
  if (live.script && /<\/script/i.test(live.script)) problems.push("live.script must not contain </script");
  if (live.capabilities !== undefined && (typeof live.capabilities !== "object" || Array.isArray(live.capabilities))) problems.push("live.capabilities must be an object");
  return problems;
}

/** Wraps every demo table so it scrolls inside its box, and labels each cell so the CSS can stack rows below 640px. */
export const TABLE_ENHANCE = `document.querySelectorAll(".live-demo table").forEach(function(t){if(!t.parentElement.classList.contains("live-table")){var w=document.createElement("div");w.className="live-table";t.before(w);w.append(t);}var h=[].map.call(t.querySelectorAll("th"),function(x){return x.textContent.trim();});t.querySelectorAll("tr").forEach(function(r){[].forEach.call(r.children,function(c,i){if(c.tagName==="TD"&&h[i])c.dataset.label=h[i];});});});`;

/** The three template slots for a content JSON; empty strings when there is no live block. */
export function liveSlots(c, baseDir = ".") {
  if (!c.live) return { LIVE: "", LIVE_CSS: "", LIVE_SCRIPT: "", capabilities: null };
  const problems = validateLive(c.live);
  if (problems.length) throw new Error(`content.live: ${problems.join("; ")}`);
  const parts = c.live.file ? partsOfPage(readFileSync(resolve(baseDir, c.live.file), "utf-8")) : { html: c.live.html, css: c.live.css ?? "", script: c.live.script ?? "" };
  if (/<\/script/i.test(parts.script)) throw new Error("content.live: the demo script must not contain </script");
  // top-level await is a SyntaxError in a classic script: the whole demo script died and the chips never appeared (CORE-693)
  const type = /\bimport\b|\bexport\b|\bawait\b/.test(parts.script) ? ' type="module"' : "";
  return {
    LIVE: `<section class="live"><h2>${esc(c.live.title ?? "Live demo")}</h2><div class="live-demo">${parts.html}</div></section>`,
    LIVE_CSS: scopeCss(parts.css),
    LIVE_SCRIPT: `<script>${TABLE_ENHANCE}</script>` + (parts.script ? `\n<script${type}>\n${parts.script}\n</script>` : ""),
    capabilities: c.live.capabilities ?? null,
  };
}
