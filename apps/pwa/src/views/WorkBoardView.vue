<template>
  <div class="view-work-board">
    <AppLoadingState v-if="loading" />
    <AppEmptyState v-else-if="teams === null" :title="t('workBoard.forbidden')" :subtitle="t('workBoard.forbiddenHint')" />
    <AppErrorState
      v-else-if="loadFailure"
      :error="loadFailure"
      :refresh-label="t('app.errorState.refresh')"
      @refresh="load"
    />
    <template v-else>
      <WorkReadOnlyNotice v-if="readOnly" class="work-board__notice" />

      <WorkBoardToolbar
        ref="toolbarRef"
        v-model:team="team"
        v-model:query="query"
        v-model:sessions-only="sessionsOnly"
        v-model:sort="sort"
        v-model:dense="cardsDense"
        v-model:out-of-step-only="outOfStepOnly"
        v-model:show-closed="showClosed"
        v-model:assignee="assignee"
        :team-options="teamOptions"
        :people="people"
        :labels="labels"
        :selected="selectedLabels"
        :session-count="sessionCount"
        :out-of-step-count="outOfStepCount"
        :token-count="tokenCount"
        :tokens-text="tokensText"
        :compact="compact"
        @toggle-label="toggleLabel"
        @clear-labels="selectedLabels = []"
        @edit-labels="labelsOpen = true"
        @tokens="tokensOpen = true"
        @create="creating = true"
      />

      <!-- Why a card dropped on Approved went back (CORE-234). -->
      <VAlert
        v-if="notice"
        type="warning"
        variant="tonal"
        density="compact"
        closable
        class="work-board__notice"
        data-testid="work-board-notice"
        :text="t('workBoard.approved.notMoved', { key: notice.key, reason: t(`workBoard.approved.${notice.missing}`) })"
        @click:close="notice = null"
      />

      <!-- By label: one lane per label, each with the same status columns; the lanes scroll sideways together. -->
      <div
        v-if="sort === 'label' && lanes.length"
        class="work-board__lanes"
        :class="{ 'work-board__lanes--compact': compact, 'work-board__lanes--closed': openClosed.includes('done'), 'work-board__lanes--canceled': canceledColumn && openClosed.includes('canceled') }"
        data-testid="work-board-lanes"
      >
        <section v-for="lane in lanes" :key="laneId(lane)" class="work-board__lane" :data-testid="`work-lane-${lane.label ?? 'none'}`">
          <button
            type="button"
            class="work-board__lane-head"
            :aria-expanded="!isCollapsed(lane)"
            :aria-label="t(isCollapsed(lane) ? 'workBoard.lane.expand' : 'workBoard.lane.collapse', { name: laneName(lane) })"
            :data-testid="`work-lane-toggle-${lane.label ?? 'none'}`"
            @click="toggleLane(lane)"
          >
            <VIcon :icon="isCollapsed(lane) ? 'mdi-chevron-right' : 'mdi-chevron-down'" size="18" aria-hidden="true" />
            <WorkLabelChip v-if="lane.label !== null" :name="lane.label" />
            <span v-else class="work-board__lane-none">{{ t("workBoard.labels.none") }}</span>
            <span class="work-board__lane-count">{{ lane.items.length }}</span>
          </button>
          <WorkBoardColumns
            v-if="!isCollapsed(lane)"
            :items="lane.items"
            :layout="compact ? 'list' : 'columns'"
            :expanded="openClosed"
            :canceled="canceledColumn"
            lane
            @open="openItem"
            @move="moveBy"
            @drop="moveTo"
            @label="toggleLabel"
          />
        </section>
      </div>
      <WorkBoardColumns
        v-else
        :items="onBoard"
        :layout="compact ? 'tabs' : 'columns'"
        :expanded="openClosed"
        :canceled="canceledColumn"
        :totals="counts"
        :remaining="remaining"
        @open="openItem"
        @move="moveBy"
        @drop="moveTo"
        @label="toggleLabel"
        @more="loadMore"
        @expand="expandClosed"
      />
    </template>

    <WorkItemDialog
      :item-key="openKey"
      :creating="creating"
      :initial-item="openedItem"
      :read-only="readOnly"
      :teams="teams ?? []"
      :default-team="team === ALL_TEAMS ? null : team"
      :labels="labels"
      @close="closeDialog"
      @saved="onSaved"
    />
    <WorkSessionTokensDialog :open="tokensOpen" @close="tokensOpen = false" @active="(n) => (tokenCount = n)" />
    <WorkLabelsDialog :open="labelsOpen" :labels="labels" @close="labelsOpen = false" @saved="onLabelSaved" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useWorkBoardFilters } from "../composables/useWorkBoardFilters";
import { useNotifications } from "../composables/useNotifications";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import AppLoadingState from "../components/AppLoadingState.vue";
import AppEmptyState from "../components/AppEmptyState.vue";
import AppErrorState from "../components/AppErrorState.vue";
import WorkBoardColumns from "../components/workBoard/WorkBoardColumns.vue";
import WorkBoardToolbar from "../components/workBoard/WorkBoardToolbar.vue";
import WorkItemDialog from "../components/workBoard/WorkItemDialog.vue";
import WorkLabelChip from "../components/workBoard/WorkLabelChip.vue";
import WorkReadOnlyNotice from "../components/workBoard/WorkReadOnlyNotice.vue";
import WorkLabelsDialog from "../components/workBoard/WorkLabelsDialog.vue";
import WorkSessionTokensDialog from "../components/workBoard/WorkSessionTokensDialog.vue";
import { WORK_BOARD_CONTEXT } from "../components/workBoard/workBoardContext";
import { APP_STORAGE_KEYS } from "../config/storageKeys";
import {
  ALL_TEAMS,
  SESSION_LABEL,
  fetchSessionTokens,
  fetchWorkItems,
  fetchWorkLabels,
  fetchWorkPeople,
  fetchWorkSetup,
  groupByLabel,
  approvedBlocker,
  neighbourStatus,
  outOfStep,
  patchWorkItem,
  refreshWorkItems,
  shownLabels,
  workFailureReason,
  type WorkItemQuery,
  type WorkLabelLane,
} from "../composables/useWorkBoard";
import type { WorkItem, WorkItemPage, WorkLabel, WorkLabelColor, WorkPerson, WorkStatus, WorkTeam } from "../types/workBoard";

/**
 * Platform work board (CORE-177): every team's tickets (CORE + one key per client) as kanban
 * columns, one status per tab on phones. Platform admins only. ?item=CORE-12 opens a card.
 * Shortcuts: `/` search, `n` new item, `[` / `]` move the focused card, Esc closes the card.
 *
 * CORE-219: filters (Claude sessions, labels), label lanes instead of one priority-sorted
 * board, compact cards, and a refresh every minute so a session's live dot appears and fades.
 * The filters live in the URL (?team, ?labels, ?sessions, ?sort); density and folded lanes are
 * this browser's own. A phone starts with compact cards and folded lanes.
 */
const REFRESH_MS = 60_000;
const SEARCH_DEBOUNCE_MS = 300;
/** Tickets per closed column page (CORE-195). */
const PAGE = 25;
const CLOSED: WorkStatus[] = ["done", "canceled"];
const { t } = useI18n();
const { show } = useNotifications();
const route = useRoute();
const { smAndDown } = useDisplay();

interface BoardPrefs {
  dense: boolean;
  /** The phone's own choice: compact there until switched off. */
  densePhone: boolean;
  /** Folded lanes: lower-cased label names, "" for the "No label" lane. */
  collapsed: string[];
}

function readPrefs(): BoardPrefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(APP_STORAGE_KEYS.workBoard) ?? "{}");
    const saved = typeof raw === "object" && raw !== null ? (raw as Partial<Record<keyof BoardPrefs, unknown>>) : {};
    return {
      dense: saved.dense === true,
      densePhone: saved.densePhone !== false,
      collapsed: Array.isArray(saved.collapsed) ? saved.collapsed.filter((v): v is string => typeof v === "string") : [],
    };
  } catch {
    // benign: storage is blocked or holds something else; the board starts with its defaults
    return { dense: false, densePhone: true, collapsed: [] };
  }
}

const prefs = readPrefs();
const loading = ref(true);
const loadFailure = ref<unknown>(null);
const teams = ref<WorkTeam[] | null>([]);
/** This server takes no writes (CORE-586). */
const readOnly = ref(false);
const items = ref<WorkItem[]>([]);
const labels = ref<WorkLabel[]>([]);
const query = ref<string | null>("");
const creating = ref(false);
/** Only tickets a Claude Code session created (label `session`, CORE-187). */
const { team, sessionsOnly, selectedLabels, assignee, sort, patchQuery } = useWorkBoardFilters();
/** Platform staff the assignee filter offers. */
const people = ref<WorkPerson[]>([]);
/** Tickets per status for the filters, from the API (CORE-195); a column's heading shows this, not what is loaded. */
const counts = ref<Partial<Record<WorkStatus, number>>>({});
/** Next page per closed status; absent when everything is loaded. */
const cursors = ref<Partial<Record<WorkStatus, string>>>({});
let loadSeq = 0;
const dense = ref(prefs.dense);
const densePhone = ref(prefs.densePhone);
const collapsed = ref<string[]>(prefs.collapsed);
/** On a phone every lane starts folded; the ones opened stay open for this visit. */
const openedPhone = ref<string[]>([]);
/** Only Needs Review tickets git disagrees with (CORE-221). */
const outOfStepOnly = ref(false);
/** Done and Canceled show folded with their count; a closed column loads only once it is opened (CORE-195). */
const openClosed = ref<WorkStatus[]>([]);
const showClosed = computed({
  get: () => CLOSED.every((status) => openClosed.value.includes(status)),
  set: (value: boolean) => {
    if (value) for (const status of CLOSED) void expandClosed(status);
    else foldClosed();
  },
});
const tokensOpen = ref(false);
const labelsOpen = ref(false);
/** Tokens that still work; null until the first answer (the key then shows no number). */
const tokenCount = ref<number | null>(null);
const now = ref(Date.now());
/** The ticket that could not enter Approved, and what it lacks (CORE-234). */
const notice = ref<{ key: string; missing: "priority" | "done_when" } | null>(null);
const toolbarRef = ref<{ focusSearch: () => void } | null>(null);
const compact = computed(() => smAndDown.value);
/** Card density for the screen in hand: the phone and the desktop each keep their own. */
const cardsDense = computed({
  get: () => (compact.value ? densePhone.value : dense.value),
  set: (value: boolean) => {
    if (compact.value) densePhone.value = value;
    else dense.value = value;
  },
});

const colors = computed(() => {
  const map: Record<string, WorkLabelColor> = {};
  for (const label of labels.value) map[label.name.toLowerCase()] = label.color;
  return map;
});
provide(WORK_BOARD_CONTEXT, { colors, dense: cardsDense, now });

const teamOptions = computed(() => [
  { value: ALL_TEAMS, label: t("workBoard.allTeams") },
  ...(teams.value ?? []).map((tm) => ({ value: tm.key, label: tm.key })),
]);

/** The server already applied team, labels, assignee and text; only "out of step" is still worked out here. */
const sessionCount = computed(() => items.value.filter((item) => item.labels.includes(SESSION_LABEL)).length);
const outOfStepCount = computed(() => items.value.filter(outOfStep).length);
const visible = computed(() => (outOfStepOnly.value ? items.value.filter(outOfStep) : items.value));
const canceledColumn = computed(() => (counts.value.canceled ?? 0) > 0);
/** What the columns and lanes get: closed tickets only for the closed columns that are open. */
const onBoard = computed(() => visible.value.filter((item) => !CLOSED.includes(item.status) || openClosed.value.includes(item.status)));
/** Tickets still to fetch per closed status; 0 hides the "Show more" button. */
const remaining = computed(() => {
  const out: Partial<Record<WorkStatus, number>> = {};
  for (const status of CLOSED) {
    if (!cursors.value[status]) continue;
    const loaded = items.value.filter((item) => item.status === status).length;
    out[status] = Math.max(1, (counts.value[status] ?? 0) - loaded);
  }
  return out;
});
const lanes = computed(() => groupByLabel(onBoard.value));
const tokensText = computed(() =>
  tokenCount.value === null ? t("workBoard.tokens.open") : t("workBoard.tokens.count", { n: tokenCount.value }),
);

function laneId(lane: WorkLabelLane): string {
  return lane.label?.toLowerCase() ?? "";
}
function laneName(lane: WorkLabelLane): string {
  return lane.label ?? t("workBoard.labels.none");
}
function isCollapsed(lane: WorkLabelLane): boolean {
  return compact.value ? !openedPhone.value.includes(laneId(lane)) : collapsed.value.includes(laneId(lane));
}
function toggleLane(lane: WorkLabelLane): void {
  const id = laneId(lane);
  const list = compact.value ? openedPhone : collapsed;
  list.value = list.value.includes(id) ? list.value.filter((x) => x !== id) : [...list.value, id];
}

function toggleLabel(name: string): void {
  const same = (label: string) => label.toLowerCase() === name.toLowerCase();
  selectedLabels.value = selectedLabels.value.some(same) ? selectedLabels.value.filter((l) => !same(l)) : [...selectedLabels.value, name];
}

const openKey = computed(() => {
  const value = route.query.item;
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first ? first : null;
});
/** The card's row, so the dialog opens with it instead of a loader (CORE-195). */
const openedItem = computed(() => items.value.find((item) => item.key === openKey.value) ?? null);

/** The catalog and the token count dress the board; without them it still works, so a failure stays quiet here. */
async function loadLabels(): Promise<void> {
  try {
    labels.value = await fetchWorkLabels();
  } catch {
    // benign: already reported by the composable; chips fall back to the neutral colour
  }
}
async function loadTokenCount(): Promise<void> {
  try {
    tokenCount.value = (await fetchSessionTokens()).filter((token) => !token.revoked_at).length;
  } catch {
    // benign: already reported by the composable; the key shows no number
  }
}

async function loadPeople(): Promise<void> {
  try {
    people.value = await fetchWorkPeople();
  } catch {
    // benign: already reported by the composable; the assignee filter stays empty
  }
}

/** The filters the server applies: team, labels (a Claude-session filter is the `session` label), assignee, text. */
function baseQuery(): WorkItemQuery {
  return {
    team: team.value,
    labels: sessionsOnly.value ? [...selectedLabels.value, SESSION_LABEL] : selectedLabels.value,
    assignee: assignee.value || undefined,
    q: query.value ?? "",
  };
}

interface Board {
  items: WorkItem[];
  counts: Partial<Record<WorkStatus, number>>;
  cursors: Partial<Record<WorkStatus, string>>;
}

type Fetcher = (query: WorkItemQuery) => Promise<WorkItemPage | null>;

/** The open tickets, plus the first page of each closed column that is open. Null when any page failed. */
async function fetchBoard(fetcher: Fetcher, closed: readonly WorkStatus[]): Promise<Board | null> {
  const base = baseQuery();
  const pages = await Promise.all([
    fetcher(base),
    ...closed.map((status) => fetcher({ ...base, statuses: [status], limit: PAGE })),
  ]);
  const board: Board = { items: [], counts: {}, cursors: {} };
  for (const [index, page] of pages.entries()) {
    if (!page) return null;
    board.items.push(...page.items);
    Object.assign(board.counts, page.counts);
    const status = closed[index - 1];
    if (status && page.next_cursor) board.cursors[status] = page.next_cursor;
  }
  return board;
}

function apply(board: Board): void {
  items.value = board.items;
  counts.value = board.counts;
  cursors.value = board.cursors;
}

async function load(): Promise<void> {
  loading.value = true;
  loadFailure.value = null;
  try {
    const setup = await fetchWorkSetup();
    teams.value = setup?.teams ?? null;
    readOnly.value = setup?.readOnly ?? false;
    if (teams.value) {
      if (team.value !== ALL_TEAMS && !teams.value.some((tm) => tm.key === team.value)) team.value = ALL_TEAMS;
      const board = await fetchBoard(fetchWorkItems, openClosed.value);
      if (board) apply(board);
      now.value = Date.now();
      void loadLabels();
      void loadTokenCount();
      void loadPeople();
    }
  } catch (err) {
    loadFailure.value = err;
  } finally {
    loading.value = false;
  }
}

/** A filter changed: fetch the board again without the full-page loader; an older answer never lands after a newer one. */
async function reload(): Promise<void> {
  if (loading.value || loadFailure.value || !teams.value) return;
  const seq = ++loadSeq;
  const board = await fetchBoard(refreshWorkItems, openClosed.value);
  if (board && seq === loadSeq) apply(board);
}

/** Moves in flight; a refresh that lands meanwhile would put the card back where it was. */
let moving = 0;
async function refresh(): Promise<void> {
  if (loading.value || loadFailure.value || !teams.value) return;
  now.value = Date.now();
  const seq = loadSeq;
  const fresh = await fetchBoard(refreshWorkItems, []);
  if (!fresh || moving || seq !== loadSeq) return;
  // Only the open tickets are replaced; the closed pages already loaded stay.
  items.value = [...fresh.items, ...items.value.filter((item) => CLOSED.includes(item.status))];
  const next = { ...counts.value };
  for (const status of Object.keys(next) as WorkStatus[]) if (!CLOSED.includes(status)) next[status] = 0;
  counts.value = { ...next, ...fresh.counts };
}

/** Opens a folded closed column and fetches its first page. */
async function expandClosed(status: WorkStatus): Promise<void> {
  if (openClosed.value.includes(status)) return;
  openClosed.value = [...openClosed.value, status];
  await loadMore(status, true);
}

function foldClosed(): void {
  openClosed.value = [];
  items.value = items.value.filter((item) => !CLOSED.includes(item.status));
  cursors.value = {};
}

async function loadMore(status: WorkStatus, first = false): Promise<void> {
  const cursor = first ? undefined : cursors.value[status];
  if (!first && !cursor) return;
  const seq = loadSeq;
  const page = await refreshWorkItems({ ...baseQuery(), statuses: [status], limit: PAGE, cursor });
  if (!page || seq !== loadSeq) return;
  const known = new Set(items.value.map((item) => item.id));
  items.value = [...items.value, ...page.items.filter((item) => !known.has(item.id))];
  counts.value = { ...counts.value, [status]: page.counts[status] ?? counts.value[status] ?? 0 };
  const rest = { ...cursors.value };
  if (page.next_cursor) rest[status] = page.next_cursor;
  else delete rest[status];
  cursors.value = rest;
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
watch([team, selectedLabels, sessionsOnly, assignee], () => void reload());
watch(query, () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => void reload(), SEARCH_DEBOUNCE_MS);
});

function openItem(key: string): void {
  patchQuery({ item: key });
}

function closeDialog(): void {
  creating.value = false;
  patchQuery({ item: undefined });
}

function upsert(item: WorkItem): void {
  const index = items.value.findIndex((i) => i.id === item.id);
  if (index >= 0) items.value.splice(index, 1, item);
  else items.value.push(item);
}

function onSaved(item: WorkItem): void {
  upsert(item);
  // A label typed in the dialog is new to the catalog: fetch the colour the API gave it.
  if (shownLabels(item).some((label) => !(label.toLowerCase() in colors.value))) void loadLabels();
  if (creating.value) {
    creating.value = false;
    openItem(item.key);
  }
}

/** A rename reaches every item on the API; the board follows without waiting for the next refresh. */
function onLabelSaved(label: WorkLabel, previousName: string): void {
  labels.value = labels.value
    .map((l) => (l.id === label.id ? label : l))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  if (label.name === previousName) return;
  const was = previousName.toLowerCase();
  const renamed = (name: string) => (name.toLowerCase() === was ? label.name : name);
  items.value = items.value.map((item) => (item.labels.some((l) => l.toLowerCase() === was) ? { ...item, labels: item.labels.map(renamed) } : item));
  selectedLabels.value = selectedLabels.value.map(renamed);
  const moved = (id: string) => (id === was ? label.name.toLowerCase() : id);
  collapsed.value = collapsed.value.map(moved);
  openedPhone.value = openedPhone.value.map(moved);
}

/** `undoable` is false for the Undo itself, so taking a move back does not offer to undo the undo. */
async function moveTo(key: string, status: WorkStatus, undoable = true): Promise<void> {
  const item = items.value.find((i) => i.key === key);
  if (!item || item.status === status) return;
  const missing = approvedBlocker(item, status);
  notice.value = missing ? { key, missing } : null;
  if (missing) return;
  const before = item.status;
  const shift = (from: WorkStatus, to: WorkStatus) => {
    const next = { ...counts.value };
    if (next[from] !== undefined) next[from] = Math.max(0, next[from] - 1);
    next[to] = (next[to] ?? 0) + 1;
    counts.value = next;
  };
  upsert({ ...item, status, status_changed_at: new Date().toISOString() });
  shift(before, status);
  moving += 1;
  try {
    upsert(await patchWorkItem(key, { status }));
    if (undoable) {
      show(t("workBoard.moved", { key, status: t(`workBoard.status.${status}`) }), "success", undefined, {
        action: { labelKey: "notification.action.undo", run: () => moveTo(key, before, false) },
      });
    }
  } catch (err) {
    upsert({ ...item, status: before });
    shift(status, before);
    show(t("workBoard.saveError.move", { key, reason: workFailureReason(err, (k, p) => t(k, p ?? {})) }), "error");
  } finally {
    moving -= 1;
  }
}

function moveBy(key: string, step: -1 | 1): void {
  const item = items.value.find((i) => i.key === key);
  const next = item ? neighbourStatus(item.status, step) : null;
  if (next) void moveTo(key, next);
}

watch([dense, densePhone, collapsed], () => {
  try {
    const next: BoardPrefs = { dense: dense.value, densePhone: densePhone.value, collapsed: collapsed.value };
    localStorage.setItem(APP_STORAGE_KEYS.workBoard, JSON.stringify(next));
  } catch {
    // benign: storage is blocked; the choice lasts for this visit
  }
});

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
  if (openKey.value || creating.value || tokensOpen.value || labelsOpen.value) return;
  if (event.key === "/") {
    event.preventDefault();
    toolbarRef.value?.focusSearch();
  } else if (event.key === "n") {
    event.preventDefault();
    creating.value = true;
  }
}

function onVisibility(): void {
  if (document.visibilityState === "visible") void refresh();
}

let timer: ReturnType<typeof setInterval> | undefined;
/** `?new=1` (the home-screen shortcut, CORE-595) opens the New item dialog and drops itself from the URL. */
function openNewFromQuery(): void {
  if (route.query.new !== "1") return;
  creating.value = true;
  patchQuery({ new: undefined });
}
onMounted(() => {
  void load();
  openNewFromQuery();
  window.addEventListener("keydown", onKeydown);
  document.addEventListener("visibilitychange", onVisibility);
  timer = setInterval(onVisibility, REFRESH_MS);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  document.removeEventListener("visibilitychange", onVisibility);
  clearInterval(timer);
  clearTimeout(searchTimer);
});
</script>

<style scoped>
.view-work-board {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.work-board__notice {
  flex: none;
  margin-bottom: 12px;
}

.work-board__lanes {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: auto;
  padding-bottom: 12px;
}

.work-board__lane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  /* Eight 240px columns and their gaps, so every lane's columns line up. */
  min-width: 2004px;
}

/* One more column while Done is shown, and another for Canceled. */
.work-board__lanes--closed .work-board__lane {
  min-width: 2256px;
}

.work-board__lanes--closed.work-board__lanes--canceled .work-board__lane {
  min-width: 2508px;
}

.work-board__lanes--compact .work-board__lane {
  min-width: 0;
}

/* The lane's name stays in view while its columns scroll sideways. */
.work-board__lane-head {
  position: sticky;
  left: 0;
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 8px;
  min-height: 32px;
  padding: 0 8px 0 4px;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.work-board__lane-head:hover {
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.work-board__lane-head:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.work-board__lane-none {
  font-size: 0.8125rem;
  font-weight: 600;
}

.work-board__lane-count {
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
