import type {
  WorkAcEntry,
  WorkAcTest,
  WorkAcTestStatus,
  WorkActor,
  WorkActorKind,
  WorkCiState,
  WorkGitState,
  WorkLabelColor,
  WorkLink,
  WorkLinkKind,
  WorkStatus,
  WorkVerifyResult,
  WorkVerifyState,
} from "@neo/contracts";
import type { PoolClient } from "pg";
import { getDb } from "./connection.js";
import {
  inPlatformTransaction,
  insertPlatformAudit,
  type PlatformAuditActor,
} from "./platformAudit.js";

/**
 * Platform-schema SQL for the work board (CORE-177, docs/stories/platform-work-board.md).
 * Who may do what is decided in routes/workBoard.ts; this file only reads and writes, and
 * every write leaves a platform.work_item_event row in the same transaction.
 */

/** Board order. `canceled` is a closed state with no column. */
export const WORK_STATUSES = [
  "triage",
  "backlog",
  "to_spec",
  "spec_ready",
  "approved",
  "building",
  "needs_review",
  "verifying",
  "done",
  "canceled",
] as const satisfies readonly WorkStatus[];

export const WORK_LINK_KINDS = [
  "artifact",
  "spec",
  "pr",
  "ci",
  "other",
] as const satisfies readonly WorkLinkKind[];

export const WORK_CI_STATES = [
  "passed",
  "failed",
] as const satisfies readonly WorkCiState[];

/** The label palette; the PWA maps each key to a theme colour. Same list as the CHECK in migration 068. */
export const WORK_LABEL_COLORS = [
  "blue",
  "teal",
  "green",
  "amber",
  "orange",
  "red",
  "pink",
  "purple",
] as const satisfies readonly WorkLabelColor[];

/** Marks a ticket a Claude Code session created (CORE-187). Never a catalog label. */
export const WORK_SESSION_LABEL = "session";

export interface WorkLabelRow {
  id: string;
  name: string;
  color: WorkLabelColor;
  created_at: string;
}

/** Where a ticket's code is, as reported from git (CORE-221). */
export const WORK_GIT_STATES = [
  "none",
  "dev",
  "prod",
] as const satisfies readonly WorkGitState[];

/** How the post-landing test run of a ticket stands (CORE-277). null = never verified. */
export const WORK_VERIFY_STATES = [
  "pending",
  "pass",
  "fail",
] as const satisfies readonly WorkVerifyState[];

export const AC_TEST_STATUSES = [
  "pass",
  "fail",
  "skipped",
  "unknown",
] as const satisfies readonly WorkAcTestStatus[];

/** Writes each verification row's status onto the matching test, adding the AC or test when new. */
export function mergeVerifyIntoAcMap(
  map: readonly WorkAcEntry[],
  results: readonly WorkVerifyResult[],
): WorkAcEntry[] {
  const out: WorkAcEntry[] = map.map((e) => ({
    ac: e.ac,
    tests: e.tests.map((t) => ({ ...t })),
  }));
  for (const r of results) {
    let entry = out.find((e) => e.ac === r.ac);
    if (!entry) {
      entry = { ac: r.ac, tests: [] };
      out.push(entry);
    }
    const test = entry.tests.find(
      (t) => t.name === r.test || t.file === r.test,
    );
    if (test) test.status = r.status;
    else entry.tests.push({ name: r.test, file: r.test, status: r.status });
  }
  return out;
}

/**
 * Brings a stored or sent map to [{ac, tests:[{name,file,status}]}]: a "file:line" string becomes an
 * unknown-status test, and a missing map falls back to the verification rows grouped by AC.
 */
export function normalizeAcMap(
  acMap: unknown,
  verifyResults: readonly WorkVerifyResult[] | null,
): WorkAcEntry[] {
  if (Array.isArray(acMap) && acMap.length) {
    return (acMap as { ac: string; tests?: unknown[] }[]).map((entry) => ({
      ac: entry.ac,
      tests: (Array.isArray(entry.tests) ? entry.tests : []).map((t) =>
        typeof t === "string"
          ? { name: t, file: t, status: "unknown" as const }
          : (t as WorkAcTest),
      ),
    }));
  }
  return mergeVerifyIntoAcMap([], verifyResults ?? []);
}

/** An item as the API returns it: the normalized AC map and the criteria still without a test. */
export type PresentedWorkItem = Omit<WorkItemRow, "ac_map"> & {
  ac_map: WorkAcEntry[];
  missing_tests: string[];
};

export function presentWorkItem(row: WorkItemRow): PresentedWorkItem {
  const ac_map = normalizeAcMap(row.ac_map, row.verify_results);
  const inReview = row.status === "needs_review" || row.status === "verifying";
  return {
    ...row,
    ac_map,
    missing_tests: inReview
      ? ac_map.filter((e) => e.tests.length === 0).map((e) => e.ac)
      : [],
  };
}

/** Priority of the fix ticket a failed verification creates (1 = urgent … 4 = low; 0 = none). */
export const VERIFY_FIX_PRIORITY = 2;
export const VERIFY_FIX_TITLE_PREFIX = "Fix failed verification of ";

/** Keeps a ticket where it is when the board closes or tidies tickets (CORE-221, CORE-223). */
export const HOLD_LABEL = "hold";

/** Days a ticket may sit in Building without a branch before the tidy returns it to Backlog (CORE-223). */
export const BUILDING_WITHOUT_BRANCH_DAYS = 3;

/** Sets a Backlog ticket aside: the board folds it under "Later" (board-upkeep-r1 P3, CORE-234). */
export const LATER_LABEL = "later";

/** Days a Backlog ticket may go untouched before the tidy labels it `later` (CORE-234). */
export const BACKLOG_UNTOUCHED_DAYS = 60;

/** Tickets all sessions together may move from Backlog to Approved per 7 days (core-234-decisions D2). */
export const SESSION_APPROVED_PER_WEEK = 3;

/** What a backlog review may decide about one ticket (CORE-234). */
export const WORK_REVIEW_DECISIONS = [
  "keep",
  "later",
  "cancel",
  "shipped",
] as const;
export type WorkReviewDecision = (typeof WORK_REVIEW_DECISIONS)[number];

export interface WorkTeamRow {
  key: string;
  name: string;
  kind: "platform" | "client";
  company_id: string | null;
  sort_order: number;
}

export interface WorkItemRow {
  id: string;
  key: string;
  team_key: string;
  number: number;
  title: string;
  problem: string | null;
  change: string | null;
  done_when: string | null;
  status: WorkStatus;
  priority: number;
  labels: string[];
  links: WorkLink[];
  branch: string | null;
  assignee: string | null;
  /** YYYY-MM-DD */
  due_date: string | null;
  source: string;
  linear_identifier: string | null;
  /** Set when the item mirrors something outside the board, e.g. an error kind (CORE-190). */
  external_ref: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  status_changed_at: string;
  completed_at: string | null;
  /** When a Claude Code session last wrote to the item; null when none ever did (CORE-219). */
  session_active_at: string | null;
  /** null until the first git report (CORE-221). */
  git_state: WorkGitState | null;
  git_sha: string | null;
  git_checked_at: string | null;
  /** null until the first verification is queued (CORE-277). */
  verify_state: WorkVerifyState | null;
  verify_checked_at: string | null;
  verify_run_url: string | null;
  verify_results: WorkVerifyResult[] | null;
  /** Key of the fix ticket a failed verification created. */
  fix_item: string | null;
  /** Failed runs in a row; the second one creates the fix ticket (CORE-300). */
  verify_failures: number;
  /** Plain-text before/after of a change without a UI (CORE-300). */
  before_after: string | null;
  /** AC → tests → status; null until a map is sent or a verification runs (CORE-329). */
  ac_map: WorkAcEntry[] | null;
}

export interface WorkItemEventRow {
  id: string;
  kind: "created" | "status" | "comment" | "edit" | "link" | "attachment";
  from_status: WorkStatus | null;
  to_status: WorkStatus | null;
  body: string | null;
  actor: string | null;
  actor_kind: WorkActorKind;
  created_at: string;
}

const ITEM_COLUMNS = `id, team_key || '-' || number AS key, team_key, number, title, problem, change,
  done_when, status, priority, labels, links, branch, assignee, to_char(due_date, 'YYYY-MM-DD') AS due_date,
  source, linear_identifier, external_ref, created_by,
  created_at, updated_at, status_changed_at, completed_at, git_state, git_sha, git_checked_at,
  verify_state, verify_checked_at, verify_run_url, verify_results, fix_item, verify_failures, before_after, ac_map,
  (SELECT max(e.created_at) FROM platform.work_item_event e
    WHERE e.item_id = work_item.id AND e.actor_kind = 'session') AS session_active_at`;

/** CORE-12 → { team: "CORE", number: 12 }; null when the key is not shaped like one. */
export function parseWorkItemKey(
  key: string,
): { team: string; number: number } | null {
  const match = /^([A-Z][A-Z0-9]{1,9})-(\d{1,7})$/.exec(
    key.trim().toUpperCase(),
  );
  return match ? { team: match[1]!, number: Number(match[2]) } : null;
}

export async function listWorkTeams(): Promise<WorkTeamRow[]> {
  const { rows } = await getDb().query<WorkTeamRow>(
    `SELECT key, name, kind, company_id, sort_order FROM platform.work_team
      WHERE NOT archived ORDER BY sort_order, key`,
  );
  return rows;
}

export async function workTeamExists(key: string): Promise<boolean> {
  const { rows } = await getDb().query(
    `SELECT 1 FROM platform.work_team WHERE key = $1 AND NOT archived`,
    [key],
  );
  return rows.length > 0;
}

export const WORK_CLOSED_STATUSES: readonly WorkStatus[] = ["done", "canceled"];

export interface WorkItemFilter {
  team?: string | null;
  statuses?: readonly WorkStatus[] | null;
  /** Statuses `counts` covers when wider than `statuses` (Done's heading count without its tickets, CORE-195). */
  countStatuses?: readonly WorkStatus[] | null;
  /** Every label must be on the ticket (any case). */
  labels?: readonly string[];
  assignee?: string | null;
  /** Substring of the key or the title (any case). */
  q?: string | null;
  /** Max tickets per status. Switches the order to newest-change-first so a cursor can follow it. */
  limit?: number | null;
  /** Opaque cursor from a previous page; needs `limit` and exactly one status. */
  cursor?: string | null;
}

export interface WorkItemRowPage {
  items: WorkItemRow[];
  next_cursor: string | null;
  counts: Partial<Record<WorkStatus, number>>;
}

interface Cursor {
  at: string;
  id: string;
}

export function encodeWorkCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

/** null when the cursor is not one this server issued. */
export function decodeWorkCursor(raw: string): Cursor | null {
  try {
    const c = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as Partial<Cursor>;
    if (
      typeof c.at === "string" &&
      typeof c.id === "string" &&
      !Number.isNaN(Date.parse(c.at)) &&
      /^[0-9a-f-]{36}$/i.test(c.id)
    ) {
      return { at: c.at, id: c.id };
    }
  } catch {
    /* fall through */
  }
  return null;
}

export async function listWorkItems(
  filter: WorkItemFilter = {},
): Promise<WorkItemRowPage> {
  const labels = (filter.labels ?? []).map((l) => l.toLowerCase());
  const q = filter.q ? filter.q.replace(/[\\%_]/g, "\\$&") : null;
  const base = [
    filter.team ?? null,
    filter.statuses ?? null,
    labels.length ? labels : null,
    filter.assignee ?? null,
    q,
  ];
  // Every wanted label must appear among the ticket's labels (case-insensitive).
  const where = `archived_at IS NULL
    AND ($1::text IS NULL OR team_key = $1)
    AND ($2::text[] IS NULL OR status = ANY($2))
    AND ($3::text[] IS NULL OR $3::text[] <@ (SELECT coalesce(array_agg(lower(x)), '{}') FROM unnest(labels) AS x))
    AND ($4::text IS NULL OR lower(assignee) = lower($4))
    AND ($5::text IS NULL OR (team_key || '-' || number) ILIKE '%' || $5 || '%' ESCAPE '\\'
                          OR title ILIKE '%' || $5 || '%' ESCAPE '\\')`;

  const counts: Partial<Record<WorkStatus, number>> = {};
  const countRows = await getDb().query<{ status: WorkStatus; n: string }>(
    `SELECT status, count(*) AS n FROM platform.work_item WHERE ${where} GROUP BY status`,
    [
      base[0],
      filter.countStatuses ?? filter.statuses ?? null,
      ...base.slice(2),
    ],
  );
  for (const r of countRows.rows) counts[r.status] = Number(r.n);

  const limit = filter.limit ?? null;
  if (limit === null) {
    const { rows } = await getDb().query<WorkItemRow>(
      `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE ${where}
        ORDER BY priority = 0, priority, status_changed_at DESC, id DESC`,
      base,
    );
    return { items: rows, next_cursor: null, counts };
  }

  const cursor = filter.cursor ? decodeWorkCursor(filter.cursor) : null;
  const { rows } = await getDb().query<WorkItemRow & { cursor_at: string }>(
    `SELECT * FROM (
       SELECT ${ITEM_COLUMNS},
              to_char(status_changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at,
              row_number() OVER (PARTITION BY status ORDER BY status_changed_at DESC, id DESC) AS rn
         FROM platform.work_item
        WHERE ${where}
          AND ($6::timestamptz IS NULL OR (status_changed_at, id) < ($6::timestamptz, $7::uuid))
     ) t WHERE rn <= $8 + 1
     ORDER BY status_changed_at DESC, id DESC`,
    [...base, cursor?.at ?? null, cursor?.id ?? null, limit],
  );

  // One extra row per status tells whether another page exists; only the single-status
  // request hands out a cursor, since a cursor follows one status's order.
  const taken = new Map<string, number>();
  const items: WorkItemRow[] = [];
  let more: (WorkItemRow & { cursor_at: string }) | null = null;
  let last: (WorkItemRow & { cursor_at: string }) | null = null;
  for (const r of rows) {
    const n = (taken.get(r.status) ?? 0) + 1;
    taken.set(r.status, n);
    if (n > limit) {
      more = r;
      continue;
    }
    const { cursor_at: _at, ...item } = r;
    void _at;
    items.push(item as WorkItemRow);
    last = r;
  }
  const single = filter.statuses?.length === 1;
  const next_cursor =
    single && more && last
      ? encodeWorkCursor({ at: last.cursor_at, id: last.id })
      : null;
  return { items, next_cursor, counts };
}

/** Archives done/canceled tickets whose last status change is over `days` old; returns how many. */
export async function archiveClosedWorkItems(days: number): Promise<number> {
  const { rowCount } = await getDb().query(
    `UPDATE platform.work_item SET archived_at = now()
      WHERE archived_at IS NULL AND status = ANY($1)
        AND status_changed_at < now() - make_interval(days => $2)`,
    [WORK_CLOSED_STATUSES, days],
  );
  return rowCount ?? 0;
}

export async function getWorkItem(
  team: string,
  number: number,
): Promise<WorkItemRow | null> {
  const { rows } = await getDb().query<WorkItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2`,
    [team, number],
  );
  return rows[0] ?? null;
}

export async function getWorkItemByExternalRef(
  ref: string,
): Promise<WorkItemRow | null> {
  const { rows } = await getDb().query<WorkItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE external_ref = $1`,
    [ref],
  );
  return rows[0] ?? null;
}

export async function listWorkItemEvents(
  itemId: string,
): Promise<WorkItemEventRow[]> {
  const { rows } = await getDb().query<WorkItemEventRow>(
    `SELECT id, kind, from_status, to_status, body, actor, actor_kind, created_at
       FROM platform.work_item_event WHERE item_id = $1 ORDER BY created_at, id`,
    [itemId],
  );
  return rows;
}

async function insertEvent(
  client: PoolClient,
  itemId: string,
  actor: WorkActor,
  event: {
    kind: WorkItemEventRow["kind"];
    from_status?: WorkStatus | null;
    to_status?: WorkStatus | null;
    body?: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO platform.work_item_event (item_id, kind, from_status, to_status, body, actor, actor_kind)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      itemId,
      event.kind,
      event.from_status ?? null,
      event.to_status ?? null,
      event.body ?? null,
      actor.name,
      actor.kind,
    ],
  );
}

const LABEL_COLUMNS = "id, name, color, created_at";

export async function listWorkLabels(): Promise<WorkLabelRow[]> {
  const { rows } = await getDb().query<WorkLabelRow>(
    `SELECT ${LABEL_COLUMNS} FROM platform.work_label ORDER BY lower(name)`,
  );
  return rows;
}

/**
 * Makes sure every name has a catalog row and returns the names in the catalog's spelling
 * (names match in any case). A new label takes the palette colour the fewest labels use.
 * `session` passes through untouched.
 */
async function ensureWorkLabels(
  client: PoolClient,
  names: readonly string[],
): Promise<string[]> {
  const wanted = names.filter((n) => n.toLowerCase() !== WORK_SESSION_LABEL);
  for (const name of wanted) {
    await client.query(
      `INSERT INTO platform.work_label (name, color)
       SELECT $1, (
         SELECT p.color FROM unnest($2::text[]) WITH ORDINALITY AS p(color, ord)
           LEFT JOIN platform.work_label l ON l.color = p.color
          GROUP BY p.color, p.ord ORDER BY count(l.id), p.ord LIMIT 1)
       ON CONFLICT (lower(name)) DO NOTHING`,
      [name, [...WORK_LABEL_COLORS]],
    );
  }
  const { rows } = wanted.length
    ? await client.query<{ name: string }>(
        `SELECT name FROM platform.work_label WHERE lower(name) = ANY($1)`,
        [wanted.map((n) => n.toLowerCase())],
      )
    : { rows: [] };
  const spelling = new Map(rows.map((r) => [r.name.toLowerCase(), r.name]));
  return [...new Set(names.map((n) => spelling.get(n.toLowerCase()) ?? n))];
}

/**
 * Renames and/or recolours a catalog label. A rename rewrites the name on every item that
 * carries it and logs an `edit` there, all in this transaction. Null when the id is unknown;
 * "duplicate" when another label already has the name.
 */
export async function updateWorkLabel(
  id: string,
  patch: { name?: string; color?: WorkLabelColor },
  actor: WorkActor,
): Promise<WorkLabelRow | "duplicate" | null> {
  return inPlatformTransaction(async (client) => {
    const current = (
      await client.query<WorkLabelRow>(
        `SELECT ${LABEL_COLUMNS} FROM platform.work_label WHERE id = $1 FOR UPDATE`,
        [id],
      )
    ).rows[0];
    if (!current) return null;
    const name = patch.name ?? current.name;
    if (name.toLowerCase() !== current.name.toLowerCase()) {
      const taken = await client.query(
        `SELECT 1 FROM platform.work_label WHERE lower(name) = lower($1) AND id <> $2`,
        [name, id],
      );
      if (taken.rows.length) return "duplicate";
    }
    const { rows } = await client.query<WorkLabelRow>(
      `UPDATE platform.work_label SET name = $2, color = $3 WHERE id = $1 RETURNING ${LABEL_COLUMNS}`,
      [id, name, patch.color ?? current.color],
    );
    if (name !== current.name) {
      const touched = await client.query<{ id: string }>(
        `UPDATE platform.work_item SET labels = array_replace(labels, $1, $2), updated_at = now()
          WHERE labels @> ARRAY[$1]::text[] RETURNING id`,
        [current.name, name],
      );
      for (const item of touched.rows)
        await insertEvent(client, item.id, actor, {
          kind: "edit",
          body: "labels",
        });
    }
    return rows[0]!;
  });
}

export interface WorkItemInsert {
  team: string;
  title: string;
  problem?: string | null;
  change?: string | null;
  done_when?: string | null;
  status?: WorkStatus;
  priority?: number;
  labels?: string[];
  links?: WorkLink[];
  assignee?: string | null;
  due_date?: string | null;
  source?: "manual" | "agent" | "session" | "problem_report" | "error";
  external_ref?: string | null;
}

/** Takes the team's next number under a row lock, so KEY-n never repeats. */
export async function createWorkItem(
  input: WorkItemInsert,
  actor: WorkActor,
): Promise<WorkItemRow> {
  return inPlatformTransaction((client) =>
    insertWorkItem(client, input, actor),
  );
}

async function insertWorkItem(
  client: PoolClient,
  input: WorkItemInsert,
  actor: WorkActor,
): Promise<WorkItemRow> {
  {
    const team = await client.query<{ number: number }>(
      `UPDATE platform.work_team SET next_number = next_number + 1
        WHERE key = $1 AND NOT archived RETURNING next_number - 1 AS number`,
      [input.team],
    );
    const number = team.rows[0]?.number;
    if (number === undefined)
      throw new Error(`unknown work team ${input.team}`);
    const status = input.status ?? "backlog";
    const { rows } = await client.query<WorkItemRow>(
      `INSERT INTO platform.work_item
         (team_key, number, title, problem, change, done_when, status, priority, labels, links, source, created_by,
          assignee, due_date, external_ref)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15)
       RETURNING ${ITEM_COLUMNS}`,
      [
        input.team,
        number,
        input.title,
        input.problem ?? null,
        input.change ?? null,
        input.done_when ?? null,
        status,
        input.priority ?? 0,
        await ensureWorkLabels(client, input.labels ?? []),
        JSON.stringify(input.links ?? []),
        input.source ??
          (actor.kind === "agent" || actor.kind === "session"
            ? actor.kind
            : "manual"),
        actor.name,
        input.assignee ?? null,
        input.due_date ?? null,
        input.external_ref ?? null,
      ],
    );
    const item = rows[0]!;
    await insertEvent(client, item.id, actor, {
      kind: "created",
      to_status: status,
    });
    return item;
  }
}

export interface WorkItemRowPatch {
  title?: string;
  problem?: string | null;
  change?: string | null;
  done_when?: string | null;
  priority?: number;
  labels?: string[];
  branch?: string | null;
  assignee?: string | null;
  due_date?: string | null;
  before_after?: string | null;
  ac_map?: WorkAcEntry[] | null;
  status?: WorkStatus;
  /** Stored on the status event (CORE-388: the evidence a session closed a ticket with). */
  status_note?: string;
  add_links?: WorkLink[];
  remove_links?: string[];
}

const EDITABLE_FIELDS = [
  "before_after",
  "ac_map",
  "title",
  "problem",
  "change",
  "done_when",
  "priority",
  "labels",
  "branch",
  "assignee",
  "due_date",
] as const;

/**
 * Applies a patch and logs it: one `status` event for a move, one `edit` event naming the
 * changed fields, one `link` event per added or removed link. `check` sees the locked current
 * row first, so a permission decision that depends on the current status can't race a move.
 */
export async function updateWorkItem(
  team: string,
  number: number,
  patch: WorkItemRowPatch,
  actor: WorkActor,
  check?: (current: WorkItemRow, client: PoolClient) => void | Promise<void>,
): Promise<WorkItemRow | null> {
  return inPlatformTransaction(async (client) => {
    const current = (
      await client.query<WorkItemRow>(
        `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
        [team, number],
      )
    ).rows[0];
    if (!current) return null;
    await check?.(current, client);

    if (patch.labels)
      patch = {
        ...patch,
        labels: await ensureWorkLabels(client, patch.labels),
      };
    const changed = EDITABLE_FIELDS.filter(
      (f) =>
        patch[f] !== undefined &&
        JSON.stringify(patch[f]) !== JSON.stringify(current[f]),
    );
    let links = current.links;
    const linkEvents: string[] = [];
    for (const link of patch.add_links ?? []) {
      const state = link.state ? ` (${link.state})` : "";
      const existing = links.find((l) => l.url === link.url);
      if (!existing) {
        links = [...links, link];
        linkEvents.push(`+ ${link.kind} ${link.url}${state}`);
      } else if (link.state && link.state !== existing.state) {
        // The same CI run linked again with its result: the link stays, its state moves on.
        links = links.map((l) =>
          l === existing ? { ...l, state: link.state } : l,
        );
        linkEvents.push(`~ ${existing.kind} ${link.url}${state}`);
      }
    }
    for (const url of patch.remove_links ?? []) {
      if (!links.some((l) => l.url === url)) continue;
      links = links.filter((l) => l.url !== url);
      linkEvents.push(`- ${url}`);
    }
    const moved = patch.status !== undefined && patch.status !== current.status;
    if (!changed.length && !linkEvents.length && !moved) return current;

    const next = {
      ...current,
      ...Object.fromEntries(changed.map((f) => [f, patch[f]])),
    } as WorkItemRow;
    const status = moved ? patch.status! : current.status;
    const { rows } = await client.query<WorkItemRow>(
      `UPDATE platform.work_item SET
         title = $3, problem = $4, change = $5, done_when = $6, priority = $7, labels = $8, branch = $9,
         links = $10::jsonb, status = $11, assignee = $13, due_date = $14, before_after = $15, ac_map = $16::jsonb, updated_at = now(),
         status_changed_at = CASE WHEN $12 THEN now() ELSE status_changed_at END,
         completed_at = CASE WHEN $12 THEN (CASE WHEN $11 IN ('done', 'canceled') THEN now() END) ELSE completed_at END
       WHERE team_key = $1 AND number = $2
       RETURNING ${ITEM_COLUMNS}`,
      [
        team,
        number,
        next.title,
        next.problem,
        next.change,
        next.done_when,
        next.priority,
        next.labels,
        next.branch,
        JSON.stringify(links),
        status,
        moved,
        next.assignee,
        next.due_date,
        next.before_after,
        next.ac_map == null ? null : JSON.stringify(next.ac_map),
      ],
    );
    if (moved)
      await insertEvent(client, current.id, actor, {
        kind: "status",
        from_status: current.status,
        to_status: status,
        body: patch.status_note ?? null,
      });
    if (changed.length)
      await insertEvent(client, current.id, actor, {
        kind: "edit",
        body: changed.join(", "),
      });
    for (const body of linkEvents)
      await insertEvent(client, current.id, actor, { kind: "link", body });
    return rows[0]!;
  });
}

export async function addWorkItemComment(
  team: string,
  number: number,
  body: string,
  actor: WorkActor,
  check?: (current: WorkItemRow) => void,
): Promise<WorkItemEventRow | null> {
  return inPlatformTransaction(async (client) => {
    const current = (
      await client.query<WorkItemRow>(
        `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
        [team, number],
      )
    ).rows[0];
    if (!current) return null;
    check?.(current);
    const { rows } = await client.query<WorkItemEventRow>(
      `INSERT INTO platform.work_item_event (item_id, kind, body, actor, actor_kind)
       VALUES ($1, 'comment', $2, $3, $4)
       RETURNING id, kind, from_status, to_status, body, actor, actor_kind, created_at`,
      [current.id, body, actor.name, actor.kind],
    );
    await client.query(
      `UPDATE platform.work_item SET updated_at = now() WHERE id = $1`,
      [current.id],
    );
    return rows[0]!;
  });
}

export interface WorkGitReport {
  team: string;
  number: number;
  state: Exclude<WorkGitState, "none">;
  sha: string;
}

/**
 * Stores what git says about each reported ticket (CORE-221). With `complete` the report
 * covers the whole repository, so every other ticket becomes `none`. With `close` (the prod
 * smoke test passed) each Needs Review ticket that is on prod and not labeled `hold` moves
 * to Done, with a status event and a comment. A state change alone leaves no event: it is
 * a fact about git, not an edit of the ticket.
 *
 * With `tidy` (CORE-223) Building keeps only tickets somebody is building: one that git sees
 * on dev or prod moves to Needs Review, unless a person sent it back from there for rework;
 * one with no branch (neither the `branch` field nor a remote branch in `tidy.branches`) and
 * nothing merged after BUILDING_WITHOUT_BRANCH_DAYS returns to Backlog. Tickets labeled
 * `hold` stay. Each move leaves a status event and a comment.
 *
 * The same tidy (CORE-234) labels a Backlog ticket `later` when nothing touched it for
 * BACKLOG_UNTOUCHED_DAYS, with an edit event and a comment. `updated_at` stays as it was:
 * the board's own label is not a touch.
 */
export async function applyWorkGitStates(
  reports: readonly WorkGitReport[],
  options: {
    complete: boolean;
    close: { smoke_url: string } | null;
    tidy?: { branches: readonly { team: string; number: number }[] } | null;
    /** CORE-277: queue the post-landing test run for Needs Review tickets that reached dev. */
    verify?: boolean;
  },
  actor: WorkActor,
): Promise<{
  updated: number;
  closed: string[];
  tidied: { to_review: string[]; to_backlog: string[]; to_later: string[] };
  verifying?: string[];
}> {
  return inPlatformTransaction(async (client) => {
    const teams = reports.map((r) => r.team);
    const numbers = reports.map((r) => r.number);
    const { rowCount } = await client.query(
      `UPDATE platform.work_item w SET git_state = r.state, git_sha = r.sha, git_checked_at = now()
         FROM unnest($1::text[], $2::int[], $3::text[], $4::text[]) AS r(team, number, state, sha)
        WHERE w.team_key = r.team AND w.number = r.number`,
      [teams, numbers, reports.map((r) => r.state), reports.map((r) => r.sha)],
    );
    if (options.complete) {
      await client.query(
        `UPDATE platform.work_item w SET git_state = 'none', git_sha = NULL, git_checked_at = now()
          WHERE NOT EXISTS (SELECT 1 FROM unnest($1::text[], $2::int[]) AS r(team, number)
                             WHERE r.team = w.team_key AND r.number = w.number)`,
        [teams, numbers],
      );
    }
    const closed: string[] = [];
    if (options.close) {
      const { rows } = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET status = 'done', status_changed_at = now(), completed_at = now(), updated_at = now()
          WHERE status = 'needs_review' AND git_state = 'prod' AND NOT ($1 = ANY (labels))
            AND verify_state IS DISTINCT FROM 'fail'
          RETURNING ${ITEM_COLUMNS}`,
        [HOLD_LABEL],
      );
      for (const item of rows) {
        await insertEvent(client, item.id, actor, {
          kind: "status",
          from_status: "needs_review",
          to_status: "done",
        });
        await insertEvent(client, item.id, actor, {
          kind: "comment",
          body: `Closed automatically: commit ${(item.git_sha ?? "").slice(0, 7)} is on prod and the prod smoke test passed (${options.close.smoke_url}). Label a ticket "${HOLD_LABEL}" to keep it in Needs Review.`,
        });
        closed.push(item.key);
      }
    }
    const toReview: string[] = [];
    const toBacklog: string[] = [];
    const toLater: string[] = [];
    if (options.tidy) {
      const merged = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET status = 'needs_review', status_changed_at = now(), updated_at = now()
          WHERE status = 'building' AND git_state IN ('dev', 'prod') AND NOT ($1 = ANY (labels))
            AND 'needs_review' IS DISTINCT FROM (SELECT e.from_status FROM platform.work_item_event e
                                                  WHERE e.item_id = work_item.id AND e.kind = 'status'
                                                  ORDER BY e.id DESC LIMIT 1)
          RETURNING ${ITEM_COLUMNS}`,
        [HOLD_LABEL],
      );
      for (const item of merged.rows) {
        await insertEvent(client, item.id, actor, {
          kind: "status",
          from_status: "building",
          to_status: "needs_review",
        });
        await insertEvent(client, item.id, actor, {
          kind: "comment",
          body: `Moved to Needs Review automatically: commit ${(item.git_sha ?? "").slice(0, 7)} is on ${item.git_state}. Label a ticket "${HOLD_LABEL}" to keep it in Building.`,
        });
        toReview.push(item.key);
      }
      const idle = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET status = 'backlog', status_changed_at = now(), updated_at = now()
          WHERE status = 'building' AND branch IS NULL AND COALESCE(git_state, 'none') = 'none'
            AND status_changed_at < now() - make_interval(days => $2::int)
            AND NOT ($1 = ANY (labels))
            AND NOT EXISTS (SELECT 1 FROM unnest($3::text[], $4::int[]) AS b(team, number)
                             WHERE b.team = work_item.team_key AND b.number = work_item.number)
          RETURNING ${ITEM_COLUMNS}`,
        [
          HOLD_LABEL,
          BUILDING_WITHOUT_BRANCH_DAYS,
          options.tidy.branches.map((b) => b.team),
          options.tidy.branches.map((b) => b.number),
        ],
      );
      for (const item of idle.rows) {
        await insertEvent(client, item.id, actor, {
          kind: "status",
          from_status: "building",
          to_status: "backlog",
        });
        await insertEvent(client, item.id, actor, {
          kind: "comment",
          body: `Returned to Backlog automatically: ${BUILDING_WITHOUT_BRANCH_DAYS} days in Building with no branch and nothing merged. Building is for tickets with a branch (pnpm board branch). Label a ticket "${HOLD_LABEL}" to keep it there.`,
        });
        toBacklog.push(item.key);
      }
      const later = (await ensureWorkLabels(client, [LATER_LABEL]))[0]!;
      const untouched = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET labels = array_append(labels, $2)
          WHERE status = 'backlog' AND updated_at < now() - make_interval(days => $3::int)
            AND NOT (labels && ARRAY[$1, $2]::text[])
          RETURNING ${ITEM_COLUMNS}`,
        [HOLD_LABEL, later, BACKLOG_UNTOUCHED_DAYS],
      );
      for (const item of untouched.rows) {
        await insertEvent(client, item.id, actor, {
          kind: "edit",
          body: "labels",
        });
        await insertEvent(client, item.id, actor, {
          kind: "comment",
          body: `Set aside as "${later}" automatically: nothing touched this ticket for ${BACKLOG_UNTOUCHED_DAYS} days. Remove the label to bring it back; label a ticket "${HOLD_LABEL}" to keep it out of this rule.`,
        });
        toLater.push(item.key);
      }
    }
    const verifying: string[] = [];
    if (options.verify) {
      const queued = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET status = 'verifying', verify_state = 'pending',
                status_changed_at = now(), updated_at = now()
          WHERE status = 'needs_review' AND git_state = 'dev' AND verify_state IS NULL
            AND NOT ($1 = ANY (labels))
          RETURNING ${ITEM_COLUMNS}`,
        [HOLD_LABEL],
      );
      for (const item of queued.rows) {
        await insertEvent(client, item.id, actor, {
          kind: "status",
          from_status: "needs_review",
          to_status: "verifying",
        });
        await insertEvent(client, item.id, actor, {
          kind: "comment",
          body: `Verification queued automatically: commit ${(item.git_sha ?? "").slice(0, 7)} is on dev. The full tests and the dev smoke test run next. Label a ticket "${HOLD_LABEL}" to skip it.`,
        });
        verifying.push(item.key);
      }
    }
    return {
      updated: rowCount ?? 0,
      closed: closed.sort(),
      tidied: {
        to_review: toReview.sort(),
        to_backlog: toBacklog.sort(),
        to_later: toLater.sort(),
      },
      ...(options.verify ? { verifying: verifying.sort() } : {}),
    };
  });
}

export class WorkVerifyConflictError extends Error {}

/** Re-queues verification of a Needs Review or Verifying ticket (CORE-277 D2). */
export async function requeueWorkVerify(
  team: string,
  number: number,
  actor: WorkActor,
): Promise<WorkItemRow | null> {
  return inPlatformTransaction(async (client) => {
    const current = (
      await client.query<WorkItemRow>(
        `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
        [team, number],
      )
    ).rows[0];
    if (!current) return null;
    if (current.status !== "needs_review" && current.status !== "verifying") {
      throw new WorkVerifyConflictError(
        `${current.key} is in ${current.status}; only Needs Review or Verifying can be verified`,
      );
    }
    const { rows } = await client.query<WorkItemRow>(
      `UPDATE platform.work_item SET status = 'verifying', verify_state = 'pending', verify_failures = 0,
              status_changed_at = CASE WHEN status = 'verifying' THEN status_changed_at ELSE now() END, updated_at = now()
        WHERE id = $1 RETURNING ${ITEM_COLUMNS}`,
      [current.id],
    );
    if (current.status !== "verifying") {
      await insertEvent(client, current.id, actor, {
        kind: "status",
        from_status: current.status,
        to_status: "verifying",
      });
    }
    await insertEvent(client, current.id, actor, {
      kind: "comment",
      body: "Verification re-run requested.",
    });
    return rows[0]!;
  });
}

export interface WorkVerifyOutcome {
  state: Exclude<WorkVerifyState, "pending">;
  run_url: string;
  results: WorkVerifyResult[];
}

/**
 * Stores a finished verification (CORE-277): the ticket returns to Needs Review with the result,
 * the AC -> test map and the run as a `ci` link. A red run creates one fix ticket in Approved,
 * linked back; a repeated red run reuses it.
 */
export async function recordWorkVerifyResult(
  team: string,
  number: number,
  outcome: WorkVerifyOutcome,
  actor: WorkActor,
): Promise<WorkItemRow | null> {
  return inPlatformTransaction(async (client) => {
    const current = (
      await client.query<WorkItemRow>(
        `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
        [team, number],
      )
    ).rows[0];
    if (!current) return null;
    if (current.status !== "verifying") {
      throw new WorkVerifyConflictError(
        `${current.key} is in ${current.status}, not Verifying`,
      );
    }
    const ciState = outcome.state === "pass" ? "passed" : "failed";
    const existing = current.links.find((l) => l.url === outcome.run_url);
    const links = existing
      ? current.links.map((l) =>
          l === existing ? { ...l, state: ciState } : l,
        )
      : [
          ...current.links,
          { kind: "ci" as const, url: outcome.run_url, state: ciState },
        ];

    // Each reported check lands on its own test in the AC map (CORE-329).
    const acMapJson = JSON.stringify(
      mergeVerifyIntoAcMap(
        normalizeAcMap(current.ac_map, null),
        outcome.results,
      ),
    );

    // One red run proves little (a flaky test, a deploy still rolling out): the ticket waits in
    // Verifying for the next run, and only a second red run marks it and opens a fix ticket (CORE-300 D4).
    if (outcome.state === "fail" && current.verify_failures === 0) {
      const { rows } = await client.query<WorkItemRow>(
        `UPDATE platform.work_item SET verify_failures = 1, verify_run_url = $2, verify_results = $3::jsonb,
                verify_checked_at = now(), links = $4::jsonb, ac_map = $5::jsonb, updated_at = now()
          WHERE id = $1 RETURNING ${ITEM_COLUMNS}`,
        [
          current.id,
          outcome.run_url,
          JSON.stringify(outcome.results),
          JSON.stringify(links),
          acMapJson,
        ],
      );
      await insertEvent(client, current.id, actor, {
        kind: "comment",
        body: `Verification failed once (${outcome.run_url}). It runs once more before the ticket is marked and a fix ticket is created.`,
      });
      return rows[0]!;
    }
    // The same run reported again is not a second failure.
    if (outcome.state === "fail" && current.verify_run_url === outcome.run_url)
      return current;

    let fixKey = current.fix_item;
    // Circuit breaker (CORE-736): one red run fails every ticket it verified, but needs one fix.
    // While a verify-fix card is still open in the team, later failures join it instead of opening more.
    if (outcome.state === "fail" && !fixKey) {
      const open = (
        await client.query<WorkItemRow>(
          `SELECT ${ITEM_COLUMNS} FROM platform.work_item
            WHERE team_key = $1 AND source = 'agent' AND title LIKE $2
              AND status NOT IN ('done', 'canceled')
            ORDER BY number LIMIT 1 FOR UPDATE`,
          [current.team_key, `${VERIFY_FIX_TITLE_PREFIX}%`],
        )
      ).rows[0];
      if (open) {
        fixKey = open.key;
        await insertEvent(client, open.id, actor, {
          kind: "comment",
          body: `${current.key} also failed verification (${outcome.run_url}). No separate fix card: this one covers it.`,
        });
      }
    }
    if (outcome.state === "fail" && !fixKey) {
      const failing = outcome.results.filter((r) => r.status === "fail");
      const fix = await insertWorkItem(
        client,
        {
          team: current.team_key,
          title:
            `${VERIFY_FIX_TITLE_PREFIX}${current.key}: ${current.title}`.slice(
              0,
              200,
            ),
          problem: [
            `The post-landing verification of ${current.key} failed (${outcome.run_url}).`,
            ...failing.map((r) => `- ${r.ac}: ${r.test}`),
          ].join("\n"),
          change: `Make the failing checks pass without reverting ${current.key}.`,
          done_when: `- The verification of ${current.key} passes (re-run it from the card).`,
          status: "approved",
          priority: VERIFY_FIX_PRIORITY,
          links: [{ kind: "ci", url: outcome.run_url, state: "failed" }],
          source: "agent",
        },
        actor,
      );
      fixKey = fix.key;
    }

    const { rows } = await client.query<WorkItemRow>(
      `UPDATE platform.work_item SET status = 'needs_review', verify_state = $2, verify_run_url = $3,
              verify_results = $4::jsonb, verify_checked_at = now(), fix_item = $5, links = $6::jsonb,
              verify_failures = CASE WHEN $2 = 'pass' THEN 0 ELSE verify_failures + 1 END,
              ac_map = $7::jsonb, status_changed_at = now(), updated_at = now()
        WHERE id = $1 RETURNING ${ITEM_COLUMNS}`,
      [
        current.id,
        outcome.state,
        outcome.run_url,
        JSON.stringify(outcome.results),
        fixKey,
        JSON.stringify(links),
        acMapJson,
      ],
    );
    await insertEvent(client, current.id, actor, {
      kind: "status",
      from_status: "verifying",
      to_status: "needs_review",
    });
    await insertEvent(client, current.id, actor, {
      kind: "comment",
      body:
        outcome.state === "pass"
          ? `Verification passed (${outcome.run_url}). Ready to close.`
          : `Verification failed (${outcome.run_url}). Fix ticket: ${fixKey}.`,
    });
    return rows[0]!;
  });
}

export interface WorkVerifyVoid {
  /** Tickets whose mark from this run was cleared. */
  voided: string[];
  /** Fix tickets nobody had touched: canceled. */
  canceled: string[];
  /** Fix tickets somebody already works on: left alone, with a comment. */
  kept: string[];
}

/**
 * Takes back everything one verification run reported (CORE-300 D1): a run whose checks were
 * broken says nothing about the tickets. Every ticket it marked loses the mark, the result and
 * the run link; a ticket still in Needs Review is queued again by the next git report. The fix
 * ticket the run created is canceled when nobody has touched it (still Approved, no branch).
 */
export async function voidWorkVerifyRun(
  runUrl: string,
  actor: WorkActor,
): Promise<WorkVerifyVoid> {
  return inPlatformTransaction(async (client) => {
    const { rows: marked } = await client.query<WorkItemRow>(
      `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE verify_run_url = $1 ORDER BY team_key, number FOR UPDATE`,
      [runUrl],
    );
    const out: WorkVerifyVoid = { voided: [], canceled: [], kept: [] };
    for (const item of marked) {
      await client.query(
        `UPDATE platform.work_item SET
                verify_state = CASE WHEN status = 'verifying' THEN 'pending' END,
                verify_run_url = NULL, verify_results = NULL, verify_checked_at = NULL,
                verify_failures = 0, fix_item = NULL, links = $2::jsonb, updated_at = now()
          WHERE id = $1`,
        [item.id, JSON.stringify(item.links.filter((l) => l.url !== runUrl))],
      );
      await insertEvent(client, item.id, actor, {
        kind: "comment",
        body: `Verification run ${runUrl} was voided: its result said nothing about this ticket. The mark is cleared.`,
      });
      out.voided.push(item.key);

      const fixKey = item.fix_item && parseWorkItemKey(item.fix_item);
      if (!fixKey) continue;
      const fix = (
        await client.query<WorkItemRow>(
          `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
          [fixKey.team, fixKey.number],
        )
      ).rows[0];
      if (!fix || fix.status === "done" || fix.status === "canceled") continue;
      if (fix.status !== "approved" || fix.branch) {
        await insertEvent(client, fix.id, actor, {
          kind: "comment",
          body: `Verification run ${runUrl} was voided, so ${item.key} may never have failed. Somebody already works on this ticket, so it stays open: check whether it is still needed.`,
        });
        out.kept.push(fix.key);
        continue;
      }
      await client.query(
        `UPDATE platform.work_item SET status = 'canceled', status_changed_at = now(), completed_at = now(), updated_at = now()
          WHERE id = $1`,
        [fix.id],
      );
      await insertEvent(client, fix.id, actor, {
        kind: "status",
        from_status: fix.status,
        to_status: "canceled",
      });
      await insertEvent(client, fix.id, actor, {
        kind: "comment",
        body: `Canceled: verification run ${runUrl} was voided, so ${item.key} never failed.`,
      });
      out.canceled.push(fix.key);
    }
    return out;
  });
}

export interface WorkReviewAnswer {
  team: string;
  number: number;
  decision: WorkReviewDecision;
}

/**
 * Applies one round of backlog-review answers (board-upkeep-r1 P3, CORE-234), all or nothing.
 * Only a ticket that is in Backlog right now is touched; `shipped` closes it only when git
 * sees its code on prod. A session's `cancel` waits until a second form (`confirm`) repeats it
 * (core-234-decisions D1). Everything else comes back in `skipped` with the reason. Each applied
 * answer leaves a comment naming the form it came from.
 */
export async function applyBacklogReview(
  form: string,
  answers: readonly WorkReviewAnswer[],
  actor: WorkActor,
  confirm?: string,
): Promise<{
  applied: { key: string; decision: WorkReviewDecision }[];
  skipped: { key: string; reason: string }[];
}> {
  return inPlatformTransaction(async (client) => {
    const applied: { key: string; decision: WorkReviewDecision }[] = [];
    const skipped: { key: string; reason: string }[] = [];
    const later = (await ensureWorkLabels(client, [LATER_LABEL]))[0]!;
    const source = confirm ? `${form}, confirmed in ${confirm}` : form;
    for (const { team, number, decision } of answers) {
      const key = `${team}-${number}`;
      const current = (
        await client.query<WorkItemRow>(
          `SELECT ${ITEM_COLUMNS} FROM platform.work_item WHERE team_key = $1 AND number = $2 FOR UPDATE`,
          [team, number],
        )
      ).rows[0];
      if (!current || current.status !== "backlog") {
        skipped.push({ key, reason: "not in Backlog" });
        continue;
      }
      if (decision === "shipped" && current.git_state !== "prod") {
        skipped.push({ key, reason: "not on prod" });
        continue;
      }
      if (decision === "cancel" && actor.kind === "session" && !confirm) {
        skipped.push({ key, reason: "cancel waits for a confirmation form" });
        continue;
      }
      let comment: string;
      if (decision === "cancel" || decision === "shipped") {
        const status: WorkStatus = decision === "cancel" ? "canceled" : "done";
        await client.query(
          `UPDATE platform.work_item SET status = $2, status_changed_at = now(), completed_at = now(), updated_at = now() WHERE id = $1`,
          [current.id, status],
        );
        await insertEvent(client, current.id, actor, {
          kind: "status",
          from_status: "backlog",
          to_status: status,
        });
        comment =
          decision === "cancel"
            ? "canceled."
            : `closed, commit ${(current.git_sha ?? "").slice(0, 7)} is on prod.`;
      } else {
        const without = current.labels.filter(
          (label) => label.toLowerCase() !== LATER_LABEL,
        );
        const labels = decision === "later" ? [...without, later] : without;
        await client.query(
          `UPDATE platform.work_item SET labels = $2, updated_at = now() WHERE id = $1`,
          [current.id, labels],
        );
        if (JSON.stringify(labels) !== JSON.stringify(current.labels))
          await insertEvent(client, current.id, actor, {
            kind: "edit",
            body: "labels",
          });
        comment =
          decision === "later"
            ? `set aside as "${later}".`
            : "stays in Backlog.";
      }
      await insertEvent(client, current.id, actor, {
        kind: "comment",
        body: `Backlog review ${source}: ${comment}`,
      });
      applied.push({ key, decision });
    }
    return { applied, skipped };
  });
}

/**
 * How many tickets sessions moved to Approved in the last 7 days. Call it inside the
 * transaction of the next move: it takes a lock, so two moves at once cannot both fit under the cap.
 */
export async function countSessionApprovals(
  client: PoolClient,
): Promise<number> {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtext('platform.work_item:session_approved'))",
  );
  const { rows } = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM platform.work_item_event
      WHERE kind = 'status' AND to_status = 'approved' AND actor_kind = 'session' AND created_at > now() - interval '7 days'`,
  );
  return rows[0]!.count;
}

export const WORK_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** A screen recording (CORE-590, D3). Images and PDF keep the 10 MB limit. */
export const WORK_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
/** Frames cut from a video outlive the closed ticket by this many days (D3). */
export const WORK_FRAME_RETENTION_DAYS = 30;
export type WorkAttachmentKind = "file" | "video" | "frame";

export interface WorkAttachmentRow {
  id: string;
  item_id: string;
  /** The comment it was posted with; null when it belongs to the item itself. */
  event_id: string | null;
  path: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
  kind: WorkAttachmentKind;
  /** The video a frame was cut from. */
  parent_id: string | null;
}

const ATTACHMENT_COLUMNS =
  "id, item_id, event_id, path, filename, mime_type, size_bytes, uploaded_by, created_at, kind, parent_id";

export async function listWorkAttachments(
  itemId: string,
): Promise<WorkAttachmentRow[]> {
  const { rows } = await getDb().query<WorkAttachmentRow>(
    `SELECT ${ATTACHMENT_COLUMNS} FROM platform.work_item_attachment WHERE item_id = $1 ORDER BY created_at, id`,
    [itemId],
  );
  return rows;
}

export async function getWorkAttachment(
  itemId: string,
  id: string,
): Promise<WorkAttachmentRow | null> {
  const { rows } = await getDb().query<WorkAttachmentRow>(
    `SELECT ${ATTACHMENT_COLUMNS} FROM platform.work_item_attachment WHERE item_id = $1 AND id = $2`,
    [itemId, id],
  );
  return rows[0] ?? null;
}

/** True when an attachment row already points at this storage object (a path may be recorded once). */
export async function workAttachmentPathTaken(path: string): Promise<boolean> {
  const { rows } = await getDb().query(`SELECT 1 FROM platform.work_item_attachment WHERE path = $1 LIMIT 1`, [path]);
  return rows.length > 0;
}

/** Records an already-uploaded object and logs it on the item. Null when `event_id` is not a comment on this item. */
export async function insertWorkAttachment(
  input: {
    item_id: string;
    event_id: string | null;
    path: string;
    filename: string;
    mime_type: string;
    size_bytes: number;
    kind?: WorkAttachmentKind;
    parent_id?: string | null;
  },
  actor: WorkActor,
): Promise<WorkAttachmentRow | null> {
  return inPlatformTransaction(async (client) => {
    const { rows } = await client.query<WorkAttachmentRow>(
      `INSERT INTO platform.work_item_attachment (item_id, event_id, path, filename, mime_type, size_bytes, uploaded_by, kind, parent_id)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9
        WHERE ($2::bigint IS NULL
           OR EXISTS (SELECT 1 FROM platform.work_item_event WHERE id = $2 AND item_id = $1 AND kind = 'comment'))
          AND ($9::uuid IS NULL
           OR EXISTS (SELECT 1 FROM platform.work_item_attachment WHERE id = $9 AND item_id = $1 AND kind = 'video'))
       RETURNING ${ATTACHMENT_COLUMNS}`,
      [
        input.item_id,
        input.event_id,
        input.path,
        input.filename,
        input.mime_type,
        input.size_bytes,
        actor.name,
        input.kind ?? "file",
        input.parent_id ?? null,
      ],
    );
    const row = rows[0];
    if (!row) return null;
    await insertEvent(client, input.item_id, actor, {
      kind: "attachment",
      body: `+ ${input.filename}`,
    });
    await client.query(
      `UPDATE platform.work_item SET updated_at = now() WHERE id = $1`,
      [input.item_id],
    );
    return row;
  });
}

/** Deletes the row and logs it; the caller removes the stored object. Null when it was not there. */
export async function deleteWorkAttachment(
  itemId: string,
  id: string,
  actor: WorkActor,
): Promise<WorkAttachmentRow | null> {
  return inPlatformTransaction(async (client) => {
    const { rows } = await client.query<WorkAttachmentRow>(
      `DELETE FROM platform.work_item_attachment WHERE item_id = $1 AND id = $2 RETURNING ${ATTACHMENT_COLUMNS}`,
      [itemId, id],
    );
    const row = rows[0];
    if (!row) return null;
    await insertEvent(client, itemId, actor, {
      kind: "attachment",
      body: `- ${row.filename}`,
    });
    return row;
  });
}

/** Platform staff who can be assigned work: active platform.users with a board role. */
export async function listWorkPeople(): Promise<
  { email: string; name: string }[]
> {
  const { rows } = await getDb().query<{ email: string; name: string }>(
    `SELECT email, name FROM platform.users WHERE is_active AND role IN ('owner', 'admin', 'support') ORDER BY name, email`,
  );
  return rows;
}

export interface WorkSessionTokenRow {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  /** `capture` tokens (CORE-589) only create a ticket through /work-capture. */
  scope: "session" | "capture";
}

const TOKEN_COLUMNS =
  "id, name, created_by, created_at, last_used_at, revoked_at, scope";

/** Stores only the token's SHA-256; the caller hands the plaintext out once (CORE-187). */
/** Issuing and revoking a token are platform-admin actions: each leaves a platform.audit row (CORE-213). */
export async function insertSessionToken(
  name: string,
  tokenSha256: string,
  createdBy: string,
  actor: PlatformAuditActor,
  scope: "session" | "capture" = "session",
): Promise<WorkSessionTokenRow> {
  return inPlatformTransaction(async (client) => {
    const { rows } = await client.query<WorkSessionTokenRow>(
      `INSERT INTO platform.work_session_token (name, token_sha256, created_by, scope) VALUES ($1, $2, $3, $4) RETURNING ${TOKEN_COLUMNS}`,
      [name, tokenSha256, createdBy, scope],
    );
    const row = rows[0]!;
    await insertPlatformAudit(client, actor, {
      action: "board.session_token.issue",
      targetType: "work_session_token",
      targetId: row.id,
      after: scope === "capture" ? { name, scope } : { name },
    });
    return row;
  });
}

export async function listSessionTokens(): Promise<WorkSessionTokenRow[]> {
  const { rows } = await getDb().query<WorkSessionTokenRow>(
    `SELECT ${TOKEN_COLUMNS} FROM platform.work_session_token ORDER BY revoked_at IS NOT NULL, created_at DESC`,
  );
  return rows;
}

/** False when the token does not exist or was already revoked. */
export async function revokeSessionToken(
  id: string,
  actor: PlatformAuditActor,
): Promise<boolean> {
  return inPlatformTransaction(async (client) => {
    const { rows } = await client.query<{ name: string }>(
      `UPDATE platform.work_session_token SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING name`,
      [id],
    );
    if (!rows[0]) return false;
    await insertPlatformAudit(client, actor, {
      action: "board.session_token.revoke",
      targetType: "work_session_token",
      targetId: id,
      before: { name: rows[0].name },
    });
    return true;
  });
}

/** The live token with this hash (touching last_used_at), or null. */
export async function touchSessionToken(
  tokenSha256: string,
  scope: "session" | "capture" = "session",
): Promise<WorkSessionTokenRow | null> {
  const { rows } = await getDb().query<WorkSessionTokenRow>(
    `UPDATE platform.work_session_token SET last_used_at = now()
      WHERE token_sha256 = $1 AND scope = $2 AND revoked_at IS NULL RETURNING ${TOKEN_COLUMNS}`,
    [tokenSha256, scope],
  );
  return rows[0] ?? null;
}

/** Re-exported so the API's own modules keep one import for board vocabulary. */
export type {
  WorkAcEntry,
  WorkAcTest,
  WorkAcTestStatus,
  WorkActor,
  WorkActorKind,
  WorkCiState,
  WorkGitState,
  WorkLabelColor,
  WorkLink,
  WorkLinkKind,
  WorkStatus,
  WorkVerifyResult,
  WorkVerifyState,
};
/** The API's historical name for WorkAcTestStatus. */
export type AcTestStatus = WorkAcTestStatus;

/**
 * Compile-time proof that each runtime list above covers its whole contract union: a status
 * added to @neo/contracts but not to a list makes one of these `never` constraints fail.
 */
type AssertNever<T extends never> = T;
export type WorkBoardListsCoverContracts = [
  AssertNever<Exclude<WorkStatus, (typeof WORK_STATUSES)[number]>>,
  AssertNever<Exclude<WorkLinkKind, (typeof WORK_LINK_KINDS)[number]>>,
  AssertNever<Exclude<WorkCiState, (typeof WORK_CI_STATES)[number]>>,
  AssertNever<Exclude<WorkLabelColor, (typeof WORK_LABEL_COLORS)[number]>>,
  AssertNever<Exclude<WorkGitState, (typeof WORK_GIT_STATES)[number]>>,
  AssertNever<Exclude<WorkVerifyState, (typeof WORK_VERIFY_STATES)[number]>>,
  AssertNever<Exclude<WorkAcTestStatus, (typeof AC_TEST_STATUSES)[number]>>,
];

/**
 * Retention for recordings (CORE-590, D3). The video goes when its ticket is closed; the frames cut
 * from it stay WORK_FRAME_RETENTION_DAYS days after the close. Returns what to remove from storage;
 * a row is deleted only by `deleteWorkMediaRow` after its object is gone, so a failed delete is retried.
 */
export async function listExpiredWorkMedia(now: Date = new Date()): Promise<{ id: string; path: string; kind: WorkAttachmentKind }[]> {
  const { rows } = await getDb().query<{ id: string; path: string; kind: WorkAttachmentKind }>(
    `SELECT a.id, a.path, a.kind
       FROM platform.work_item_attachment a
       JOIN platform.work_item i ON i.id = a.item_id
      WHERE i.status IN ('done', 'canceled')
        AND ((a.kind = 'video')
          OR (a.kind = 'frame' AND COALESCE(i.completed_at, i.status_changed_at) < $1::timestamptz - make_interval(days => $2)))
      ORDER BY a.created_at`,
    [now.toISOString(), WORK_FRAME_RETENTION_DAYS],
  );
  return rows;
}

export async function deleteWorkMediaRow(id: string): Promise<void> {
  await getDb().query(`DELETE FROM platform.work_item_attachment WHERE id = $1`, [id]);
}
