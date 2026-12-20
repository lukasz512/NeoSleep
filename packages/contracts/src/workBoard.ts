/** Platform work board (CORE-177): the shapes the API sends and the board reads. The API's DB rows live in apps/api/src/db/workBoard.ts. */

export type WorkStatus =
  | "triage"
  | "backlog"
  | "to_spec"
  | "spec_ready"
  | "approved"
  | "building"
  | "needs_review"
  | "verifying"
  | "done"
  | "canceled";

export type WorkLinkKind = "artifact" | "spec" | "pr" | "ci" | "other";

/** What a CI run ended with; a CI link without it is still running or was never reported (CORE-219). */
export type WorkCiState = "passed" | "failed";

export interface WorkLink {
  kind: WorkLinkKind;
  url: string;
  title?: string;
  /** Only on a `ci` link. */
  state?: WorkCiState;
}

export type WorkLabelColor =
  "blue" | "teal" | "green" | "amber" | "orange" | "red" | "pink" | "purple";

/** How the board is laid out: one priority-sorted board, or a lane per label. */
export type WorkBoardSort = "priority" | "label";

/** One label of the catalog (CORE-219). Items carry labels by name; the catalog gives the colour. */
export interface WorkLabel {
  id: string;
  name: string;
  color: WorkLabelColor;
  created_at: string;
}

export interface WorkTeam {
  key: string;
  name: string;
  kind: "platform" | "client";
}

export interface WorkItem {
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
  /** A platform admin's email (CORE-192). */
  assignee: string | null;
  /** YYYY-MM-DD */
  due_date: string | null;
  source: string;
  created_at: string;
  updated_at: string;
  status_changed_at: string;
  completed_at: string | null;
  /** The newest event a Claude session wrote on the item, for the live dot (CORE-219). */
  session_active_at?: string | null;
  /** Where the code is, read from git by CI (CORE-221); null until the first report. */
  git_state: WorkGitState | null;
  /** Newest commit citing the ticket. */
  git_sha: string | null;
  git_checked_at: string | null;
  /** The post-landing test run (CORE-277); null when the ticket was never verified. */
  verify_state: WorkVerifyState | null;
  verify_checked_at: string | null;
  verify_run_url: string | null;
  /** AC -> test map of the last run. */
  verify_results: WorkVerifyResult[] | null;
  /** Key of the fix ticket a failed run created. */
  fix_item: string | null;
  /** What changed, one line per element, written at the handover (CORE-300). Optional: older fixtures and API builds lack it. */
  before_after?: string | null;
  /** Acceptance criteria with the tests that prove them (CORE-329). Optional: older API builds lack it. */
  ac_map?: WorkAcEntry[] | null;
  /** ACs without any test while the ticket is in review or verifying (CORE-329). */
  missing_tests?: string[];
}

export type WorkAcTestStatus = "pass" | "fail" | "skipped" | "unknown";

export interface WorkAcTest {
  name: string;
  file: string;
  status: WorkAcTestStatus;
}

export interface WorkAcEntry {
  ac: string;
  tests: WorkAcTest[];
}

export type WorkGitState = "none" | "dev" | "prod";

export type WorkVerifyState = "pending" | "pass" | "fail";

export interface WorkVerifyResult {
  ac: string;
  test: string;
  status: "pass" | "fail" | "skipped";
}

export type WorkActorKind = "human" | "agent" | "session" | "import";

export interface WorkActor {
  name: string;
  kind: WorkActorKind;
}

export interface WorkItemEvent {
  id: string;
  kind: "created" | "status" | "comment" | "edit" | "link" | "attachment";
  from_status: WorkStatus | null;
  to_status: WorkStatus | null;
  body: string | null;
  actor: string | null;
  actor_kind: WorkActorKind;
  created_at: string;
}

export interface WorkItemDraft {
  team: string;
  title: string;
  problem?: string | null;
  change?: string | null;
  done_when?: string | null;
  priority?: number;
  status?: WorkStatus;
  assignee?: string | null;
  due_date?: string | null;
  labels?: string[];
}

export interface WorkItemPatch {
  title?: string;
  problem?: string | null;
  change?: string | null;
  done_when?: string | null;
  priority?: number;
  status?: WorkStatus;
  assignee?: string | null;
  due_date?: string | null;
  /** The whole label set, not a delta. */
  labels?: string[];
}

/** An image or PDF on an item, or on one of its comments (`event_id`). The bytes stay private; ask for a signed URL. */
export interface WorkAttachment {
  id: string;
  item_id: string;
  event_id: string | null;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
  /** `video` is a screen recording (deleted when the ticket closes), `frame` a still cut from one (kept 30 days after). */
  kind: "file" | "video" | "frame";
  parent_id: string | null;
}

/** Someone an item can be assigned to. */
export interface WorkPerson {
  email: string;
  name: string | null;
}

/** A device's token for Claude Code sessions (CORE-187); the plaintext only comes back once, on issue. */
export interface WorkSessionToken {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  /** `capture` = the Apple Shortcut's create-only token (CORE-589); absent on older servers means `session`. */
  scope?: "session" | "capture";
}

/** One answer of the board list (CORE-195): items, the cursor of the next page and per-status totals. */
export interface WorkItemPage {
  items: WorkItem[];
  next_cursor: string | null;
  counts: Partial<Record<WorkStatus, number>>;
}
