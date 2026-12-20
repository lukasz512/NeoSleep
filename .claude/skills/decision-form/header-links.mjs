// The header every page Łukasz reads carries (CORE-636): PR, Board, VS Code, in that order, the
// same buttons /ship-artifact renders. A decision form used to ship with none, so there was no
// click through to the board card or back into the session. Board and VS Code are mandatory.
import { cardUrl } from "../../../infrastructure/scripts/board.mjs";

const ICON_PATHS = {
  github: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  board: "M3 3h5a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm6.5 0h5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM16 3h5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z",
  vscode: "M23.15 2.587L18.21.21a1.494 1.494 0 0 0-1.705.29l-9.46 8.63-4.12-3.128a.999.999 0 0 0-1.276.057L.327 7.261A1 1 0 0 0 .326 8.74L3.899 12 .326 15.26a1 1 0 0 0 .001 1.479L1.65 17.94a.999.999 0 0 0 1.276.057l4.12-3.128 9.46 8.63a1.492 1.492 0 0 0 1.704.29l4.942-2.377A1.5 1.5 0 0 0 24 20.06V3.939a1.5 1.5 0 0 0-.85-1.352zm-5.146 14.861L10.826 12l7.178-5.448v10.896z",
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ICON_PATHS[name]}"/></svg>`;
const EXT = `target="_blank" rel="noopener noreferrer"`;

export const vscodeUrlOf = (id) => `vscode://anthropic.claude-code/open?session=${id}`;

/** { html, errors } for the 3-button header. `prUrl` is optional until the branch is pushed. */
export function headerLinks({ ticket, sessionId, prUrl, extra = [] }) {
  const errors = [];
  if (!ticket) errors.push("ticket: required (the Board button links to its card): set `ticket` or build from a <KEY>-<n> branch");
  if (!sessionId) errors.push("CLAUDE_CODE_SESSION_ID is not set: run this from the Claude Code session (the VS Code button needs it)");
  if (errors.length) return { html: "", errors };
  const links = [
    prUrl ? `<a class="btn primary" href="${esc(prUrl)}" ${EXT}>${icon("github")}Open PR</a>` : `<span class="btn ghost" title="Branch not pushed yet">${icon("github")}PR link after push</span>`,
    `<a class="btn" href="${esc(cardUrl(ticket))}" ${EXT}>${icon("board")}Board</a>`,
    `<a class="btn" href="${esc(vscodeUrlOf(sessionId))}" ${EXT}>${icon("vscode")}VS Code</a>`,
    ...extra.map((l) => `<a class="btn" href="${esc(l.url)}" ${EXT}>${esc(l.label)}</a>`),
  ];
  return { html: links.join(""), errors };
}
