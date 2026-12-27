// Shared artifact header band (CORE-695): the type chip (colour per kind of work), the status
// pill and the version line `v<n> · build <sha> · <dd.mm> · <what changed>`. Used by
// decision-form now and by ship-artifact next, so every page Łukasz reads starts the same way.
// English only (CLAUDE.md); Polish copy comes from the JSON `ui` block.

export const ARTIFACT_TYPES = {
  change: { label: "Small change", light: "#1d7a3e", dark: "#7fd49a" },
  ui: { label: "UI", light: "#5b3fcc", dark: "#b3a3ff" },
  infra: { label: "Infra, CI, deploy", light: "#1d4ed8", dark: "#8fb0ff" },
  data: { label: "Data and migrations", light: "#0b6e78", dark: "#5cc2cc" },
  decisions: { label: "Questions and decisions", light: "#9a5200", dark: "#f0b45c" },
  report: { label: "Report and analysis", light: "#475569", dark: "#a9b6c7" },
  security: { label: "Security and compliance", light: "#9d1b8f", dark: "#e79adf" },
  bug: { label: "Prod bug", light: "#b42318", dark: "#f2968d" },
};

export const STATUSES = {
  working: { glyph: "●", label: "In progress" },
  waiting: { glyph: "◔", label: "Waiting for you" },
  done: { glyph: "✓", label: "Done" },
  blocked: { glyph: "■", label: "Blocked" },
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Errors for the header fields; `type` is required, everything else has a default. */
export function validateHeader(data) {
  const errors = [];
  if (!(data.type in ARTIFACT_TYPES)) errors.push(`type: one of ${Object.keys(ARTIFACT_TYPES).join(", ")}`);
  if (data.status !== undefined && !(data.status in STATUSES)) errors.push(`status: one of ${Object.keys(STATUSES).join(", ")}`);
  if (data.version !== undefined && !(Number.isInteger(data.version) && data.version >= 1)) errors.push("version: integer ≥ 1");
  if (data.change !== undefined && String(data.change).length > 90) errors.push("change: ≤ 90 chars (the line stays on one row)");
  return errors;
}

/** `v3 · build a1b2c3d · 20.12 · added a cost row` (build = short commit of the branch, "local" outside git). */
export function versionLine({ version = 1, build = "local", pr, date, change }) {
  return ["v" + version, "build " + build, pr ? "PR " + pr : "", date, change].filter(Boolean).join(" · ");
}

export const ddmm = (d = new Date()) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;

/** CSS for the band: one custom property per type, dark values under both dark selectors. */
export function bandCss() {
  const vars = (mode) => Object.entries(ARTIFACT_TYPES).map(([k, t]) => `--t-${k}:${t[mode]};`).join("");
  return `
:root{${vars("light")}}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${vars("dark")}}}
:root[data-theme="dark"]{${vars("dark")}}
.band{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.chip{display:inline-flex;align-items:center;padding:4px 10px;border-radius:6px;font:600 12px var(--sans);color:var(--surface);background:var(--tc)}
.state{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;border:1px solid var(--tc);font:600 12px var(--sans);color:var(--ink)}
.appver{display:inline-flex;padding:3px 10px;border-radius:6px;font:700 12px var(--sans);letter-spacing:.04em;color:var(--warn);background:var(--warn-soft)}
.ver{font:500 12px var(--mono);color:var(--muted);flex-basis:100%}
.typebar{height:4px;border-radius:2px;background:var(--tc)}`;
}

/** Header band html: the type bar, chip, status pill and version line. */
export function bandHtml(data, { build, date = ddmm(), app } = {}) {
  const t = ARTIFACT_TYPES[data.type];
  const s = STATUSES[data.status ?? "waiting"];
  const ui = data.ui ?? {};
  const typeLabel = ui.types?.[data.type] ?? t.label;
  const statusLabel = ui.statuses?.[data.status ?? "waiting"] ?? s.label;
  const line = versionLine({ version: data.version, build, pr: data.pr, date, change: data.change });
  return `<div class="typebar" style="--tc:var(--t-${data.type})"></div>
<div class="band" style="--tc:var(--t-${data.type})"><span class="chip">${esc(typeLabel)}</span><span class="state">${s.glyph} ${esc(statusLabel)}</span>${app ? `<span class="appver">${esc(app)}</span>` : ""}<span class="ver">${esc(line)}</span></div>`;
}

/** The app badge the PWA shows ("DEV 1.2.0.705"): channel, package version, deploy build.
 *  Empty until the change has a deploy build, so a page never shows a number that is not real. */
export function appBadge({ channel = "DEV", version, appBuild }) {
  return version && Number.isInteger(appBuild) ? `${channel} ${version}.${appBuild}` : "";
}

/** After the merge (CORE-695): one calm "tests passed" notice, or an alert and a blocked status. */
export function postMergeOutcome(ciState) {
  if (ciState === "success") return { status: "done", alert: false, notice: "Tests passed after the merge." };
  if (ciState === "failure") return { status: "blocked", alert: true, notice: "Tests are red after the merge." };
  return { status: "working", alert: false, notice: "Tests are still running." };
}
