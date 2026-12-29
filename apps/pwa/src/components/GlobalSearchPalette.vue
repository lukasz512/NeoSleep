<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import { useSheetDragClose } from "../composables/useSheetDragClose";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import AppIcon from "./AppIcon.vue";
import { MAX_AI_QUESTION_CHARS } from "../composables/useAiChat";
import { useAiConversation } from "../composables/useAiConversation";
import { canUseAi } from "../composables/canUseAi";
import { useGlobalSearch, SEARCH_MIN_CHARS, type PatientHit, type PractitionerHit, type SearchHit } from "../composables/useGlobalSearch";
import { useNotifications } from "../composables/useNotifications";
import { useLibrary } from "../composables/useLibrary";
import { useDocumentInbox, canUseInbox } from "../composables/useDocumentInbox";
import { useVoiceInput } from "../composables/useVoiceInput";
import { useSpecialtyLabel } from "../composables/useSpecialtyLabel";
import { SPOTLIGHT_ACTIONS } from "../config/spotlightActions";
import { practitionerSpecialtyIcon } from "../utils/hcpLabels";
import { useRecentTerms } from "../composables/useRecentTerms";
import { useSearchRecents, type RecentEntry } from "../composables/useSearchRecents";
import { useVisibleNavRoutes } from "../composables/useVisibleNavRoutes";
import { MOBILE_BREAKPOINT } from "../config/layout";
import { useAuthStore } from "../stores/auth";
import { useRolePreviewStore } from "../stores/rolePreview";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [value: boolean] }>();

const { t } = useI18n();
const router = useRouter();
const authStore = useAuthStore();
const rolePreviewStore = useRolePreviewStore();
const { visibleNavItems } = useVisibleNavRoutes();
const search = useGlobalSearch();
const ai = useAiConversation();
const recents = useSearchRecents();
const recentTerms = useRecentTerms();
const inbox = useDocumentInbox();
const voice = useVoiceInput();
const notifications = useNotifications();

/** NEO-309: the empty palette keeps only this many page shortcuts under the recents. */
const SHORTCUT_COUNT = 3;
const KIND_ROUTE = { patient: "patient-detail", practitioner: "hcp-detail", organization: "hco-detail" } as const;
const KIND_ICON = { patient: "nav-patients", practitioner: "nav-hcp", organization: "nav-hco" } as const;

const listboxId = `gs-list-${useId()}`;
const COUNTER_FROM = 400;

const role = computed(() => rolePreviewStore.previewRole ?? authStore.user?.role);
const aiAllowed = computed(() => canUseAi(role.value));
const inboxAllowed = computed(() => canUseInbox(role.value));

const isMac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform ?? "");
const aiMode = ref(false);
const active = ref(-1);
const isPhone = ref(false);
// Keyboard focus ring only once someone tabs (WCAG 2.4.7): opening the palette focuses the input without a ring.
const keyboardNav = ref(false);
const inputEl = ref<HTMLInputElement | null>(null);
const aiEl = ref<HTMLTextAreaElement | null>(null);
const dialogEl = ref<HTMLElement | null>(null);

type Row = {
  key: string;
  id: string;
  label: string;
  sublabel: string;
  group: string;
  icon: string;
  /** Documents done/total, shown as trailing meta on desktop only (CORE-418). */
  docs?: { done: number; total: number } | null;
  go: () => void;
  /** Set on a recent row: the pin button toggles this entry. */
  recent?: { pinned: boolean };
};

const termText = computed(() => search.term.value.trim());
const searching = computed(() => termText.value.length >= SEARCH_MIN_CHARS);

const specialtyLabel = useSpecialtyLabel();
const library = useLibrary();

function patientSub(h: PatientHit): string {
  const sex = h.gender === "female" || h.gender === "male" ? t(`app.patients.sexShort.${h.gender}`) : "";
  const age = h.age === null || h.age === undefined ? "" : t("app.patients.ageShort", { age: h.age });
  return [[sex, age].filter(Boolean).join(" · "), h.diagnosis ?? ""].filter(Boolean).join(" · ");
}

function hitRows(group: "patients" | "practitioners" | "organizations", kind: RecentEntry["kind"], routeName: string): Row[] {
  const hits: SearchHit[] = search.groups.value?.[group] ?? [];
  return hits.map((h) => {
    let sublabel = h.sublabel;
    let icon: string = KIND_ICON[kind];
    let docs: Row["docs"];
    if (kind === "patient") {
      const p = h as PatientHit;
      sublabel = patientSub(p);
      docs = p.docs;
    } else if (kind === "practitioner") {
      const d = h as PractitionerHit;
      sublabel = [specialtyLabel(d.specialty), d.institution].filter(Boolean).join(" · ");
      icon = practitionerSpecialtyIcon(d.specialty);
    }
    return {
      key: `${kind}-${h.id}`,
      id: `${listboxId}-${kind}-${h.id}`,
      label: h.label,
      sublabel,
      group: kind,
      icon,
      docs,
      go: () => {
        recents.add({ key: `${kind}-${h.id}`, kind, id: h.id, label: h.label, sublabel });
        recentTerms.add(termText.value);
        void goTo({ name: routeName, params: { id: h.id } });
      },
    };
  });
}

const actionRows = computed<Row[]>(() =>
  SPOTLIGHT_ACTIONS.filter((a) => !a.roles || (role.value && a.roles.includes(role.value))).map((a) => ({
    key: `action-${a.id}`,
    id: `${listboxId}-action-${a.id}`,
    label: t(a.labelKey),
    sublabel: "",
    group: "action",
    icon: a.icon,
    go: () => void goTo(a.target),
  })),
);

/** Library titles are matched in the browser, so the typed term never leaves it for Resources (CORE-418 AC5). */
const MAX_RESOURCE_ROWS = 3;
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
const resourceRows = computed<Row[]>(() => {
  const needle = fold(termText.value);
  return library.items.value
    .map((i) => ({ id: i.id, title: i.title ?? (i.titleKey ? t(i.titleKey) : "") }))
    .filter((i) => i.title && fold(i.title).includes(needle))
    .slice(0, MAX_RESOURCE_ROWS)
    .map((i) => ({
      key: `resource-${i.id}`,
      id: `${listboxId}-resource-${i.id}`,
      label: i.title,
      sublabel: "",
      group: "resource",
      icon: "nav-resources",
      go: () => {
        recentTerms.add(termText.value);
        void goTo({ name: "resources" });
      },
    }));
});

const recentRows = computed<Row[]>(() =>
  recents.recents.value.map((e) => ({
    key: e.key,
    id: `${listboxId}-recent-${e.key}`,
    label: e.label,
    sublabel: e.sublabel,
    group: "recent",
    icon: KIND_ICON[e.kind],
    recent: { pinned: e.pinned },
    go: () => void goTo({ name: KIND_ROUTE[e.kind], params: { id: e.id } }),
  })),
);

const termRows = computed<Row[]>(() =>
  recentTerms.terms.value.map((term, i) => ({
    key: `term-${i}`,
    id: `${listboxId}-term-${i}`,
    label: term,
    sublabel: "",
    group: "term",
    icon: "search",
    go: () => {
      search.term.value = term;
      inputEl.value?.focus();
    },
  })),
);

/** CORE-664: type chips above the phone field narrow the results to one group. */
const typeFilter = ref<"patient" | "practitioner" | "organization" | null>(null);
const TYPE_CHIPS = [
  { group: "patient", labelKey: "search.patients" },
  { group: "practitioner", labelKey: "search.practitioners" },
  { group: "organization", labelKey: "search.organizations" },
] as const;
const chips = computed(() => {
  if (!isPhone.value || !searching.value) return [];
  const present = TYPE_CHIPS.map((c) => ({
    ...c,
    count: search.groups.value?.[c.group === "patient" ? "patients" : c.group === "practitioner" ? "practitioners" : "organizations"]?.length ?? 0,
  })).filter((c) => c.count > 0);
  return present.length >= 2 ? present : [];
});
/** The filter only counts while its chip is on screen, so a narrowed search can never leave an empty, unfixable list. */
const activeFilter = computed(() => (chips.value.some((c) => c.group === typeFilter.value) ? typeFilter.value : null));
function toggleType(group: (typeof TYPE_CHIPS)[number]["group"]): void {
  typeFilter.value = activeFilter.value === group ? null : group;
  active.value = -1;
}
watch(searching, (on) => {
  if (!on) typeFilter.value = null;
});

/** CORE-664: the typed text, marked inside a result name; accents and case are ignored like the search does. */
function highlight(text: string): { text: string; hit: boolean }[] {
  const needle = fold(termText.value);
  if (!needle) return [{ text, hit: false }];
  let folded = "";
  const origin: number[] = [];
  Array.from(text).forEach((ch, i) => {
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) origin.push(i);
    folded += f;
  });
  const chars = Array.from(text);
  const at = folded.indexOf(needle);
  if (at < 0) return [{ text, hit: false }];
  const from = origin[at];
  const to = origin[at + needle.length - 1] + 1;
  return [
    { text: chars.slice(0, from).join(""), hit: false },
    { text: chars.slice(from, to).join(""), hit: true },
    { text: chars.slice(to).join(""), hit: false },
  ].filter((part) => part.text !== "");
}

const pageRows = computed<Row[]>(() => {
  const needle = termText.value.toLowerCase();
  return visibleNavItems.value
    .filter((p) => !needle || p.label.toLowerCase().includes(needle))
    .map((p) => ({
      key: `page-${p.name}`,
      id: `${listboxId}-page-${p.name}`,
      label: p.label,
      sublabel: "",
      group: "page",
      icon: `nav-${p.name}`,
      go: () => void goTo({ path: p.path }),
    }));
});

const aiRow = computed<Row | null>(() =>
  aiAllowed.value && searching.value
    ? {
        key: "ai",
        id: `${listboxId}-ai`,
        label: t("search.ai.entry", { question: termText.value }),
        sublabel: "",
        group: "ai",
        icon: "nav-ai",
        go: () => openAi(),
      }
    : null,
);

const sections = computed(() => {
  const out: { group: string; title: string; rows: Row[] }[] = [];
  if (searching.value) {
    out.push({ group: "patient", title: t("search.patients"), rows: hitRows("patients", "patient", "patient-detail") });
    out.push({ group: "practitioner", title: t("search.practitioners"), rows: hitRows("practitioners", "practitioner", "hcp-detail") });
    out.push({ group: "organization", title: t("search.organizations"), rows: hitRows("organizations", "organization", "hco-detail") });
    out.push({ group: "resource", title: t("search.resources"), rows: resourceRows.value });
  }
  if (!searching.value) {
    // CORE-664: on a phone the last typed searches come first, so they end up next to the field.
    if (isPhone.value) out.push({ group: "term", title: t("search.recentTerms"), rows: termRows.value });
    out.push({ group: "recent", title: t("search.recent"), rows: recentRows.value });
    out.push({ group: "action", title: t("search.quickActions"), rows: actionRows.value });
    out.push({ group: "page", title: t("search.goTo"), rows: pageRows.value.slice(0, SHORTCUT_COUNT) });
  } else {
    out.push({ group: "page", title: t("search.pages"), rows: pageRows.value });
  }
  const filtered = out.filter((s) => s.rows.length > 0 && (!activeFilter.value || s.group === activeFilter.value));
  // CORE-434: with nothing found the empty block carries the one Ask AI button, so no second entry here.
  if (aiRow.value && !emptyResults.value) filtered.push({ group: "ai", title: "", rows: [aiRow.value] });
  // CORE-557: on a phone the field is at the bottom, so the order runs upwards from it
  // and the quick actions leave the list for the pill row beside the field.
  if (!isPhone.value) return filtered;
  return filtered
    .filter((s) => s.group !== "action")
    .map((s) => ({ ...s, rows: [...s.rows].reverse() }))
    .reverse();
});

const pillRows = computed(() => (isPhone.value && !searching.value ? actionRows.value : []));
/** Rows of one group only, for the count in the phone group header. */
function countOf(section: { group: string; rows: Row[] }): number | null {
  return isPhone.value && searching.value && section.group !== "ai" ? section.rows.length : null;
}

const rows = computed(() => sections.value.flatMap((s) => s.rows));
const activeId = computed(() => (active.value >= 0 ? rows.value[active.value]?.id : undefined));

const resultCount = computed(() => (searching.value ? search.total.value + pageRows.value.length : pageRows.value.length));
const loadingResults = computed(() => searching.value && search.status.value === "loading");
const emptyResults = computed(() => searching.value && search.status.value === "ok" && resultCount.value === 0);
/** NEO-309: loading shows no text, only the dim glow; empty has its own centred block. */
const statusKey = computed(() => {
  if (!searching.value) return "";
  if (search.status.value === "rate_limited") return "search.rate_limited";
  if (search.status.value === "error") return "search.error";
  return "";
});
const liveText = computed(() => (search.status.value === "ok" || !searching.value ? t("search.count", { n: resultCount.value }, resultCount.value) : ""));

/** CORE-434: on desktop the panel body eases to its content height instead of jumping. */
const bodyContentEl = ref<HTMLElement | null>(null);
const bodyHeight = ref<number | null>(null);
let bodyObserver: ResizeObserver | null = null;
watch(bodyContentEl, (el) => {
  bodyObserver?.disconnect();
  bodyObserver = null;
  bodyHeight.value = null;
  if (!el || isPhone.value || typeof ResizeObserver === "undefined") return;
  bodyObserver = new ResizeObserver(() => {
    bodyHeight.value = el.offsetHeight;
  });
  bodyObserver.observe(el);
});
onBeforeUnmount(() => bodyObserver?.disconnect());
const bodyStyle = computed(() => (bodyHeight.value === null || isPhone.value ? undefined : { height: `${bodyHeight.value}px` }));

const aiLength = computed(() => ai.question.value.length);
const aiOver = computed(() => aiLength.value > MAX_AI_QUESTION_CHARS);

watch(rows, (list) => {
  if (active.value >= list.length) active.value = list.length - 1;
});
watch(
  () => search.term.value,
  () => {
    active.value = -1;
  },
);

// The library list is fetched once, the first time someone searches (CORE-418).
watch(searching, (on) => {
  if (on && library.items.value.length === 0) void library.load();
});

watch(
  () => props.open,
  async (open) => {
    if (open) {
      keyboardNav.value = false;
      isPhone.value = typeof window !== "undefined" && window.innerWidth < MOBILE_BREAKPOINT;
      if (inboxAllowed.value) void inbox.loadWaiting();
      void voice.loadStatus();
      await nextTick();
      inputEl.value?.focus();
    } else {
      search.clear();
      typeFilter.value = null;
      ai.reset();
      aiMode.value = false;
      active.value = -1;
    }
  },
  { immediate: true },
);

function close(): void {
  emit("update:open", false);
}

/** CORE-484: the microphone fills the search box with the transcript; denial leaves typing intact. */
async function onMic(): Promise<void> {
  if (voice.state.value === "listening") {
    const text = await voice.stop();
    if (text) search.term.value = text;
    return;
  }
  await voice.start();
}

/** CORE-512: one standing line under the box; the files themselves are assigned in the Inbox view. */
const waitingLine = computed(() => {
  const n = inbox.waiting.value.length;
  if (!n) return "";
  const soonest = inbox.waiting.value.reduce((a, b) => (a.expiresAt <= b.expiresAt ? a : b));
  return t("search.inbox.waitingLine", { n, date: new Date(soonest.expiresAt).toLocaleDateString() });
});
function onOpenInbox(): void {
  void goTo({ name: "inbox" });
}

/** NEO-309: the X clears what was typed first and closes only when the input is already empty. */
function onCloseClick(): void {
  if (search.term.value !== "") {
    search.term.value = "";
    active.value = -1;
    inputEl.value?.focus();
    return;
  }
  close();
}

/** NEO-309: three glow strengths: a small one at the start, a middle one while searching, the full one for the AI. */
const glowLevel = computed(() => (aiMode.value ? "ai" : searching.value ? "search" : "start"));
const glowBusy = computed(() => loadingResults.value || (aiMode.value && ai.loading.value));

async function goTo(
  target: { name: string; params: { id: string } } | { name: string; query?: Record<string, string> } | { path: string },
): Promise<void> {
  close();
  await router.push(target);
}

function openAi(): void {
  ai.question.value = termText.value;
  aiMode.value = true;
  void ai.ask();
}

async function backToSearch(): Promise<void> {
  aiMode.value = false;
  await nextTick();
  inputEl.value?.focus();
}

function move(delta: number): void {
  const n = rows.value.length;
  if (n === 0) return;
  // On a phone the best match is the last row, so both arrows start there.
  if (active.value < 0) active.value = isPhone.value || delta < 0 ? n - 1 : 0;
  else active.value = (active.value + delta + n) % n;
  if (isPhone.value) void nextTick(() => document.getElementById(activeId.value ?? "")?.scrollIntoView?.({ block: "nearest" }));
}

/** The entrance stagger starts at the field: the first row on desktop, the last one on a phone. */
function staggerIndex(row: (typeof rows.value)[number]): number {
  const index = rows.value.indexOf(row);
  return Math.min(isPhone.value ? rows.value.length - 1 - index : index, 8);
}

function onInputKeydown(e: KeyboardEvent): void {
  if (e.isComposing) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    move(1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    move(-1);
  } else if (e.key === "Enter") {
    e.preventDefault();
    if ((e.metaKey || e.ctrlKey) && aiAllowed.value && searching.value) {
      openAi();
      return;
    }
    const row = rows.value[active.value];
    if (row) row.go();
    else if (emptyResults.value && aiAllowed.value) openAi();
  }
}

function onAiKeydown(e: KeyboardEvent): void {
  if (e.isComposing) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    void ai.ask();
  }
}

function onDialogKeydown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    e.preventDefault();
    if (aiMode.value) void backToSearch();
    else close();
    return;
  }
  if (e.key !== "Tab" || !dialogEl.value) return;
  keyboardNav.value = true;
  const items = Array.from(dialogEl.value.querySelectorAll<HTMLElement>("button, input, textarea, [tabindex]:not([tabindex='-1'])")).filter(
    (el) => !el.hasAttribute("disabled"),
  );
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/** CORE-351 AC4: the phone sheet follows the finger on the grabber and closes past a threshold. */
const DRAG_CLOSE_PX = 96;
const dragY = ref<number | null>(null);
let dragOrigin: number | null = null;
const panelStyle = computed(() => ({
  ...(viewportBox.value ? { top: `${viewportBox.value.top}px`, height: `${viewportBox.value.height}px` } : {}),
  ...(dragY.value === null ? {} : { transform: `translateY(${dragY.value}px)`, opacity: 1 - Math.min(dragY.value / (DRAG_CLOSE_PX * 3), 0.6), transition: "none" }),
}));

/** CORE-557: iOS does not shrink the layout viewport for the keyboard, so the phone panel follows the visual one. */
const viewportBox = ref<{ top: number; height: number } | null>(null);
function syncViewport(): void {
  const vv = window.visualViewport;
  viewportBox.value = vv && isPhone.value ? { top: vv.offsetTop, height: vv.height } : null;
}
function watchViewport(on: boolean): void {
  const method = on ? "addEventListener" : "removeEventListener";
  window.visualViewport?.[method]("resize", syncViewport);
  window.visualViewport?.[method]("scroll", syncViewport);
}
watch(
  () => props.open,
  (open) => {
    watchViewport(open);
    if (open) syncViewport();
  },
  { immediate: true, flush: "post" },
);
onBeforeUnmount(() => watchViewport(false));

/** CORE-557: the best match sits at the end of the phone list, so keep the list scrolled to it. */
const scrollEl = ref<HTMLElement | null>(null);
function scrollToField(): void {
  if (isPhone.value && scrollEl.value) scrollEl.value.scrollTop = scrollEl.value.scrollHeight;
}
/** A reopened list, a new set of rows, the keyboard and the status lines all move the end of the list. */
watch(
  [scrollEl, () => rows.value.map((r) => r.key).join(), () => viewportBox.value?.height, () => voice.state.value, waitingLine],
  async () => {
    await nextTick();
    scrollToField();
  },
  { flush: "post" },
);

/** CORE-773: the whole phone sheet is draggable, and the page behind stays put. */
const rootEl = ref<HTMLElement | null>(null);
useSheetDragClose({
  root: rootEl,
  scroller: scrollEl,
  enabled: computed(() => props.open && isPhone.value),
  onOffset: (px) => {
    dragY.value = px;
  },
  onClose: () => close(),
});

function onDragStart(e: PointerEvent): void {
  dragOrigin = e.clientY;
  dragY.value = 0;
  (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
}
function onDragMove(e: PointerEvent): void {
  if (dragOrigin === null) return;
  dragY.value = Math.max(0, e.clientY - dragOrigin);
}
function onDragEnd(e: PointerEvent): void {
  if (dragOrigin === null) return;
  const dy = e.clientY - dragOrigin;
  dragOrigin = null;
  dragY.value = null;
  if (dy > DRAG_CLOSE_PX) close();
}
</script>

<template>
  <Teleport to="body">
    <Transition name="gs">
      <div v-if="open" ref="rootEl" class="gs-root" :class="{ 'gs-root--phone': isPhone, 'gs-root--kbd': keyboardNav }">
        <div class="gs-scrim" data-testid="gs-scrim" @click="close" />
        <div
          ref="dialogEl"
          class="gs-panel"
          :class="[`gs-panel--${glowLevel}`, { 'gs-panel--busy': glowBusy }]"
          :style="panelStyle"
          role="dialog"
          aria-modal="true"
          :aria-label="t('search.dialog')"
          @keydown="onDialogKeydown"
        >
          <div
            v-if="isPhone"
            class="gs-grabber"
            aria-hidden="true"
            @pointerdown="onDragStart"
            @pointermove="onDragMove"
            @pointerup="onDragEnd"
            @pointercancel="onDragEnd"
          />

          <div v-if="!aiMode" class="gs-search" data-testid="gs-search">
            <div class="gs-field">
              <div class="gs-box">
              <AppIcon name="search" class="gs-field-icon" aria-hidden="true" />
              <input
                ref="inputEl"
                v-model="search.term.value"
                class="gs-input"
                data-testid="gs-input"
                type="text"
                role="combobox"
                autocomplete="off"
                spellcheck="false"
                aria-expanded="true"
                :aria-controls="listboxId"
                :aria-activedescendant="activeId"
                :aria-label="t('search.dialog')"
                :placeholder="t('search.placeholder')"
                @keydown="onInputKeydown"
              />
              <button
                v-if="voice.enabled.value"
                type="button"
                class="gs-close gs-add"
                :class="{ 'gs-mic--on': voice.state.value === 'listening' }"
                data-testid="gs-mic"
                :aria-pressed="voice.state.value === 'listening'"
                :aria-label="t(voice.state.value === 'listening' ? 'search.voice.stop' : 'search.voice.start')"
                @click="onMic"
              >
                <AppIcon name="mic" aria-hidden="true" />
              </button>
              <kbd class="gs-shortcut" data-testid="gs-shortcut" aria-hidden="true">{{ isMac ? "⌘K" : "Ctrl K" }}</kbd>
              </div>
              <button
                type="button"
                class="gs-close gs-dismiss"
                data-testid="gs-close"
                :aria-label="search.term.value !== '' ? t('search.clearInput') : t('search.close')"
                @click="onCloseClick"
              >
                <AppIcon name="close" aria-hidden="true" />
              </button>
            </div>

            <div v-if="chips.length" class="gs-pills gs-chips" role="group" :aria-label="t('search.typeFilter')" data-testid="gs-chips">
              <button
                v-for="chip in chips"
                :key="chip.group"
                type="button"
                class="gs-pill gs-chip"
                :class="{ 'gs-chip--on': activeFilter === chip.group }"
                :aria-pressed="activeFilter === chip.group ? 'true' : 'false'"
                :data-testid="`gs-chip-${chip.group}`"
                @click="toggleType(chip.group)"
              >
                <span>{{ t(chip.labelKey) }}</span>
                <span class="gs-chip-count">{{ chip.count }}</span>
              </button>
            </div>
            <div v-else-if="pillRows.length" class="gs-pills">
              <button v-for="row in pillRows" :key="row.key" type="button" class="gs-pill" :data-testid="`gs-${row.key}`" @click="row.go()">
                <AppIcon :name="row.icon as never" class="gs-option-icon" aria-hidden="true" />
                <span>{{ row.label }}</span>
              </button>
            </div>

            <div class="gs-body" data-testid="gs-body" :style="bodyStyle">
             <div ref="scrollEl" class="gs-body-scroll">
              <div ref="bodyContentEl" class="gs-body-content">
            <p v-if="voice.state.value === 'denied' || voice.state.value === 'error'" class="gs-status gs-status--error" role="alert" data-testid="gs-voice-error">{{ t(`search.voice.${voice.state.value}`) }}</p>
            <button v-if="inboxAllowed && waitingLine" type="button" class="gs-option gs-inbox-btn" data-testid="gs-inbox-line" @click="onOpenInbox">
              <span class="gs-option-tile"><AppIcon name="file" class="gs-option-icon" aria-hidden="true" /></span>
              <span class="gs-option-label">{{ waitingLine }}</span>
            </button>
            <div :id="listboxId" class="gs-list" role="listbox" :aria-label="t('search.dialog')" :aria-busy="loadingResults ? 'true' : 'false'">
              <TransitionGroup name="gs-row">
              <template v-for="section in sections" :key="section.group">
                <div v-if="section.group === 'ai' && !isPhone" :key="`${section.group}-sep`" class="gs-ai-sep" role="presentation" data-testid="gs-ai-sep" />
                <div v-if="section.title" :key="`${section.group}-head`" class="gs-group" role="presentation" :data-testid="`gs-group-${section.group}`">
                  <span>{{ section.title }}</span>
                  <span v-if="countOf(section) !== null" class="gs-group-count" :data-testid="`gs-group-count-${section.group}`">{{ countOf(section) }}</span>
                  <button v-if="section.group === 'term'" type="button" class="gs-recent-clear" data-testid="gs-term-clear" @click="(active = -1), recentTerms.clear()">
                    {{ t("search.recent.clear") }}
                  </button>
                  <button v-if="section.group === 'recent'" type="button" class="gs-recent-clear" data-testid="gs-recent-clear" @click="(active = -1), recents.clear()">
                    {{ t("search.recent.clear") }}
                  </button>
                </div>
                <div
                  v-for="row in section.rows"
                  :id="row.id"
                  :key="row.key"
                  class="gs-option"
                  :class="{ 'gs-option--active': row.id === activeId, 'gs-option--ai': row.group === 'ai' }"
                  :style="{ '--i': staggerIndex(row) }"
                  role="option"
                  :aria-selected="row.id === activeId ? 'true' : 'false'"
                  :data-testid="row.group === 'ai' ? 'gs-ai-entry' : row.group === 'action' ? `gs-${row.key}` : `gs-option-${row.key}`"
                  @click="row.go()"
                  @mousemove="active = rows.indexOf(row)"
                >
                  <span class="gs-option-tile">
                    <AppIcon :name="row.icon as never" class="gs-option-icon" aria-hidden="true" />
                  </span>
                  <span class="gs-option-label">
                    <template v-if="isPhone && searching && row.group !== 'ai'">
                      <template v-for="(part, i) in highlight(row.label)" :key="i"><mark v-if="part.hit" class="gs-mark">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
                    </template>
                    <template v-else>{{ row.label }}</template>
                  </span>
                  <span v-if="row.sublabel" class="gs-option-sub">{{ row.sublabel }}</span>
                  <span
                    v-if="row.docs && !isPhone"
                    class="gs-option-docs"
                    role="img"
                    :data-testid="`gs-docs-${row.key}`"
                    :aria-label="t('search.docs', { done: row.docs.done, total: row.docs.total })"
                  >
                    <AppIcon name="file" class="gs-option-docs-icon" aria-hidden="true" />{{ row.docs.done }}/{{ row.docs.total }}
                  </span>
                  <button
                    v-if="row.recent"
                    type="button"
                    class="gs-pin"
                    :class="{ 'gs-pin--on': row.recent.pinned }"
                    :data-testid="`gs-pin-${row.key}`"
                    :aria-pressed="row.recent.pinned ? 'true' : 'false'"
                    :aria-label="row.recent.pinned ? t('search.recent.unpin') : t('search.recent.pin')"
                    @click.stop="(active = -1), recents.togglePin(row.key)"
                  >
                    <AppIcon name="pin" aria-hidden="true" />
                  </button>
                </div>
                <div v-if="section.group === 'ai' && isPhone" :key="`${section.group}-sep`" class="gs-ai-sep" role="presentation" data-testid="gs-ai-sep" />
              </template>
              </TransitionGroup>
            </div>

            <div v-if="emptyResults" class="gs-empty" data-testid="gs-empty">
              <AppIcon name="search" class="gs-empty-icon" aria-hidden="true" />
              <p class="gs-empty-title">{{ t("search.empty.title", { term: termText }) }}</p>
              <p class="gs-empty-hint">{{ t("search.empty.hint") }}</p>
              <button v-if="aiAllowed" type="button" class="gs-empty-ai" data-testid="gs-empty-ai" @click="openAi">{{ t("search.empty.askAi") }}</button>
            </div>
            <p v-if="statusKey" class="gs-status" data-testid="gs-status">{{ t(statusKey) }}</p>
              </div>
             </div>
            </div>
            <p class="gs-sr" aria-live="polite">{{ liveText }}</p>
          </div>

          <div v-else class="gs-ai" data-testid="gs-ai-panel">
            <div class="gs-ai-head">
              <button type="button" class="gs-close" :aria-label="t('search.ai.back')" @click="backToSearch">
                <AppIcon name="arrow-left" aria-hidden="true" />
              </button>
              <span class="gs-ai-title">{{ t("search.ai.title") }}</span>
            </div>
            <textarea
              ref="aiEl"
              v-model="ai.question.value"
              class="gs-ai-question"
              data-testid="gs-ai-question"
              rows="3"
              :aria-label="t('search.ai.title')"
              @keydown="onAiKeydown"
            />
            <div class="gs-ai-bar">
              <span class="gs-ai-hint">{{ t("search.ai.hint") }}</span>
              <span v-if="aiLength >= COUNTER_FROM" class="gs-ai-counter" :class="{ 'gs-ai-counter--over': aiOver }">
                {{ t("search.ai.counter", { n: aiLength, max: MAX_AI_QUESTION_CHARS }) }}
              </span>
              <button type="button" class="gs-send" :disabled="!ai.canAsk.value" @click="ai.ask()">{{ t("search.ai.send") }}</button>
            </div>
            <p v-if="ai.loading.value" class="gs-status" role="status">{{ t("search.ai.thinking") }}</p>
            <p v-else-if="ai.errorKey.value" class="gs-status gs-status--error" role="alert" data-testid="gs-ai-error">{{ t(ai.errorKey.value) }}</p>
            <p v-else-if="ai.answer.value" class="gs-ai-answer" data-testid="gs-ai-answer">{{ ai.answer.value }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.gs-root {
  position: fixed;
  inset: 0;
  z-index: 2400;
}
.gs-scrim {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 0.32);
  backdrop-filter: blur(6px);
}
/* Desktop: a centred palette near the top, like the approved mockup (CORE-351). */
.gs-panel {
  position: absolute;
  top: 18dvh;
  left: 50%;
  width: min(640px, calc(100% - 32px));
  max-height: min(480px, calc(100dvh - 18dvh - 32px));
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 22px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  box-shadow: 0 16px 48px rgb(0 0 0 / 0.12);
  transform: translateX(-50%);
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
/* CORE-557: the field sits at the bottom edge, so the phone layer goes above the bottom menu (9998). */
.gs-root--phone {
  z-index: 9998;
}
/* CORE-557: the phone panel is an invisible column; its parts float over the scrim and the
   field sits at the bottom, under the thumb. */
.gs-root--phone .gs-panel {
  top: auto;
  bottom: 0;
  left: 0;
  width: 100%;
  max-height: none;
  transform: none;
  height: 92dvh;
  overflow: hidden;
  padding: calc(8px + env(safe-area-inset-top)) 12px calc(12px + env(safe-area-inset-bottom));
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  pointer-events: none;
}
/* On arrival the whole border lights up in one soft rainbow that turns once around, with a
   blurred glow just inside the edge, then both fade out: the iOS Apple Intelligence look
   (CORE-390). The glow is clipped to the panel shape, so nothing is cut off mid-air. */
@property --gs-a {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}
.gs-root:not(.gs-root--phone) .gs-panel::before,
.gs-root:not(.gs-root--phone) .gs-panel::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  clip-path: inset(0 round 22px);
  pointer-events: none;
  opacity: 0;
  background: conic-gradient(
    from var(--gs-a),
    #36c9ff,
    #6a7dff,
    #b66cff,
    #ff7ac8,
    #ffb46a,
    #36c9ff
  );
  animation: var(--gs-dur, 1800ms) cubic-bezier(0.37, 0, 0.63, 1) both;
  filter: opacity(var(--gs-op, 1));
}
/* NEO-309: three glow strengths. Start is small, a normal search is in the middle, the AI is full. */
.gs-panel--start {
  --gs-op: 0.35;
  --gs-ring: 1.5px;
  --gs-dur: 1800ms;
}
.gs-panel--search {
  --gs-op: 0.55;
  --gs-ring: 2px;
  --gs-dur: 3500ms;
}
.gs-panel--ai {
  --gs-op: 1;
  --gs-ring: 3.5px;
  --gs-dur: 2200ms;
}
/* While results or the answer load, the same glow keeps turning instead of any text. */
.gs-root:not(.gs-root--phone) .gs-panel--busy::before,
.gs-root:not(.gs-root--phone) .gs-panel--busy::after {
  animation-iteration-count: infinite;
}
/* The panel gets one crisp 1.5px border, and a glow that starts exactly on that border and fades
   inward, so there is no gap or second line. Both turn once while they light up and fade out. */
.gs-root:not(.gs-root--phone) .gs-panel::before {
  padding: var(--gs-ring, 1.5px);
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
  -webkit-mask-composite: xor;
  animation-name: gs-turn, gs-lit-border;
}
/* The glow depth is uneven like firelight: blobs of different size drift along each edge, so the
   light is deep in some places and thin in others, and it moves while it turns. */
@property --gs-p1 {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 10%;
}
@property --gs-p2 {
  syntax: "<percentage>";
  inherits: false;
  initial-value: 80%;
}
.gs-root:not(.gs-root--phone) .gs-panel::after {
  mask:
    linear-gradient(to bottom, rgba(0,0,0,0.95), rgba(0,0,0,0.5) 4px, rgba(0,0,0,0.18) 10px, rgba(0,0,0,0.04) 16px, transparent 20px),
    linear-gradient(to top, rgba(0,0,0,0.95), rgba(0,0,0,0.5) 4px, rgba(0,0,0,0.18) 10px, rgba(0,0,0,0.04) 16px, transparent 20px),
    linear-gradient(to right, rgba(0,0,0,0.95), rgba(0,0,0,0.5) 4px, rgba(0,0,0,0.18) 10px, rgba(0,0,0,0.04) 16px, transparent 20px),
    linear-gradient(to left, rgba(0,0,0,0.95), rgba(0,0,0,0.5) 4px, rgba(0,0,0,0.18) 10px, rgba(0,0,0,0.04) 16px, transparent 20px),
    radial-gradient(ellipse 150px 30px at var(--gs-p1) 0, rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 90px 22px at var(--gs-p2) 0, rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 140px 28px at var(--gs-p2) 100%, rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 80px 20px at var(--gs-p1) 100%, rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 30px 100px at 0 var(--gs-p1), rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 20px 64px at 0 var(--gs-p2), rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 32px 110px at 100% var(--gs-p2), rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent),
    radial-gradient(ellipse 22px 70px at 100% var(--gs-p1), rgba(0,0,0,0.9), rgba(0,0,0,0.5) 35%, rgba(0,0,0,0.1) 65%, rgba(0,0,0,0.02) 88%, transparent);
  animation-name: gs-turn, gs-lit-shadow, gs-wander;
}
@keyframes gs-wander {
  from {
    --gs-p1: 6%;
    --gs-p2: 92%;
  }
  to {
    --gs-p1: 86%;
    --gs-p2: 14%;
  }
}
@keyframes gs-turn {
  from {
    --gs-a: 0deg;
  }
  to {
    --gs-a: 360deg;
  }
}
@keyframes gs-lit-border {
  0% { opacity: 0; }
  15% { opacity: 1; }
  70% { opacity: 0.9; }
  100% { opacity: 0; }
}
@keyframes gs-lit-shadow {
  0% { opacity: 0; }
  10% { opacity: 0; }
  30% { opacity: 1; }
  42% { opacity: 0.7; }
  55% { opacity: 0.95; }
  65% { opacity: 0.6; }
  82% { opacity: 0.22; }
  100% { opacity: 0; }
}
/* A coloured halo outside the panel edge, so the colours are visible on any backdrop. */
.gs-root:not(.gs-root--phone) .gs-panel {
  animation: gs-halo 1800ms cubic-bezier(0.37, 0, 0.63, 1) both;
}
@keyframes gs-halo {
  0% { box-shadow: 0 16px 48px rgb(0 0 0 / 0.12), 0 0 0 0 rgb(106 125 255 / 0); }
  30% { box-shadow: 0 16px 48px rgb(0 0 0 / 0.12), 0 0 22px 2px rgb(106 125 255 / 0.55), 0 0 56px 6px rgb(255 122 200 / 0.3); }
  60% { box-shadow: 0 16px 48px rgb(0 0 0 / 0.12), 0 0 26px 2px rgb(255 180 106 / 0.4), 0 0 60px 6px rgb(182 108 255 / 0.28); }
  100% { box-shadow: 0 16px 48px rgb(0 0 0 / 0.12), 0 0 0 0 rgb(106 125 255 / 0); }
}
.gs-grabber {
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  margin: -8px 0 -4px;
  touch-action: none;
  flex: none;
}
.gs-grabber::before {
  content: "";
  width: 40px;
  height: 4px;
  border-radius: 2px;
  background: rgb(var(--v-theme-on-surface) / 0.24);
  transition: width 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.gs-root--phone .gs-grabber {
  margin: 0;
}
.gs-root--phone .gs-grabber::before {
  background: rgb(255 255 255 / 0.7);
}
.gs-grabber:active::before {
  width: 48px;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.12);
}
.gs-search,
.gs-ai {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  flex: 1;
}
.gs-field {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 0 8px 0 16px;
  border-radius: 16px;
  background: rgb(var(--v-theme-on-surface) / 0.06);
}
/* Ring on the rounded field, and only after the keyboard was used (not on open). */
.gs-root--kbd .gs-field:focus-within {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.gs-shortcut {
  padding: 0 4px;
  border-radius: 4px;
  background: rgb(var(--v-theme-on-surface) / 0.08);
  font: inherit;
  font-size: 12px;
  opacity: 0.7;
}
.gs-inbox-btn {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}
.gs-inbox-btn:hover:not(:disabled) {
  background: rgb(var(--v-theme-on-surface) / 0.06);
}
.gs-field-icon {
  flex: none;
  width: 20px;
  height: 20px;
  opacity: 0.6;
}
.gs-input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 18px;
}
.gs-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.gs-mic--on {
  color: var(--v-theme-error, #b3261e);
}
.gs-close:focus-visible,
.gs-send:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.gs-box {
  display: contents;
}
.gs-root--phone .gs-search,
.gs-root--phone .gs-ai {
  justify-content: flex-start;
  pointer-events: none;
}
.gs-root--phone .gs-search {
  flex-direction: column-reverse;
}
.gs-root--phone .gs-search > *,
.gs-root--phone .gs-ai,
.gs-root--phone .gs-grabber {
  pointer-events: auto;
}
.gs-root--phone .gs-ai {
  position: relative;
  flex: 0 1 auto;
  margin-top: auto;
  padding: 12px;
  border-radius: 22px;
  background: rgb(var(--v-theme-surface));
}
.gs-root--phone .gs-field {
  min-height: 0;
  padding: 0;
  background: transparent;
}
.gs-root--phone .gs-box {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 8px;
  padding: 2px 8px 2px 16px;
  /* CORE-664: at rest the field is one neutral line; the colour only comes with a running search. */
  border: 2px solid rgba(var(--v-theme-on-surface), 0.24);
  border-radius: 28px;
  background: rgb(var(--v-theme-surface));
  transition: border-color 360ms ease;
}
.gs-root--phone .gs-box::before,
.gs-root--phone .gs-box::after,
.gs-root--phone .gs-ai::before,
.gs-root--phone .gs-ai::after {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: 28px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 480ms ease;
}
.gs-root--phone .gs-box::before,
.gs-root--phone .gs-ai::before {
  padding: 2px;
  background: conic-gradient(from var(--gs-a), #36c9ff, #6a7dff, #b66cff, #ff7ac8, #ffb46a, #36c9ff);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
.gs-root--phone .gs-box::after,
.gs-root--phone .gs-ai::after {
  box-shadow:
    0 0 18px 1px rgb(106 125 255 / 0.45),
    0 0 36px 4px rgb(255 122 200 / 0.22);
}
.gs-root--phone .gs-panel--busy .gs-box {
  border-color: transparent;
}
.gs-root--phone .gs-ai::before,
.gs-root--phone .gs-ai::after {
  border-radius: 24px;
}
.gs-root--phone .gs-panel--busy .gs-box::before,
.gs-root--phone .gs-panel--busy .gs-box::after,
.gs-root--phone .gs-panel--busy .gs-ai::before,
.gs-root--phone .gs-panel--busy .gs-ai::after {
  opacity: 1;
}
.gs-root--phone .gs-panel--busy .gs-box::before,
.gs-root--phone .gs-panel--busy .gs-ai::before {
  animation: gs-turn 2200ms linear infinite;
}
.gs-root--phone .gs-input {
  text-overflow: ellipsis;
}

.gs-root--phone .gs-shortcut {
  display: none;
}
.gs-root--phone .gs-dismiss {
  flex: none;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: rgb(var(--v-theme-surface));
}
.gs-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.gs-pill {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 22px;
  background: rgb(var(--v-theme-surface));
  color: inherit;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.gs-pill .gs-option-icon {
  color: rgb(var(--v-theme-primary));
}
.gs-pill:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
/* The results card hugs its content and is gone when there is nothing to show. */
.gs-root--phone .gs-body-content {
  padding: 16px 16px 16px;
  border-radius: 22px;
  background: rgb(var(--v-theme-surface));
}
.gs-root--phone .gs-body-content {
  display: flex;
  flex-direction: column;
}
/* CORE-664: the green Ask AI frame keeps clear air to the card edge. */
.gs-root--phone .gs-option--ai {
  margin: 4px 0;
}

/* The status lines sit next to the field, where the list is scrolled to. */
.gs-root--phone .gs-body-content > :is(.gs-status--error, .gs-inbox-btn) {
  order: 1;
}

.gs-root--phone .gs-body-content:not(:has(.gs-option, .gs-empty, .gs-status)) {
  display: none;
}
/* CORE-434: the body eases its height (desktop sets it from the content), the scroller caps it. */
.gs-body {
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  min-height: 0;
  overflow: hidden;
  max-height: calc(min(480px, 100dvh - 18dvh - 32px) - 24px - 52px - 8px);
  transition: height 440ms cubic-bezier(0.65, 0, 0.35, 1);
}
.gs-root--phone .gs-body {
  flex: 0 1 auto;
  border-radius: 22px;
  max-height: none;
  transition: none;
}
.gs-body-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.gs-body-content {
  /* Room for the rounded rows and the active ring, so the scroller never clips their corners. */
  padding: 2px;
}
.gs-list {
  overflow: visible;
}
.gs-row-move {
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.gs-row-leave-active {
  transition:
    opacity 140ms ease-out,
    transform 140ms ease-out;
}
.gs-row-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
/* The Ask AI entry is its own zone: a hairline above it and a tinted ground (CORE-434). */
.gs-ai-sep {
  height: 1px;
  margin: 10px 8px 6px;
  background: rgba(var(--v-theme-on-surface), 0.16);
}
.gs-option--ai {
  background: rgba(var(--v-theme-primary), 0.12);
}
.gs-option--ai.gs-option--active {
  background: rgba(var(--v-theme-primary), 0.18);
  box-shadow: inset 0 0 0 1px rgba(var(--v-theme-primary), 0.4);
}
.gs-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 8px 4px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.6;
}
.gs-group-count {
  margin-left: 6px;
  font-variant-numeric: tabular-nums;
}
.gs-root--phone .gs-group {
  position: sticky;
  top: 0;
  z-index: 2;
  justify-content: flex-start;
  background: rgb(var(--v-theme-surface));
  opacity: 1;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.gs-root--phone .gs-recent-clear {
  margin-left: auto;
}
.gs-chip {
  flex: 0 1 auto;
}
.gs-chip--on {
  background: rgba(var(--v-theme-primary), 0.16);
  box-shadow: inset 0 0 0 1.5px rgb(var(--v-theme-primary));
}
.gs-chip-count {
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
}
.gs-mark {
  background: rgba(var(--v-theme-primary), 0.18);
  color: inherit;
  border-radius: 4px;
  padding: 0 1px;
}
.gs-option {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 10px 12px;
  border-radius: 16px;
  cursor: pointer;
  animation: gs-rise 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(200ms + var(--i, 0) * 28ms);
}
.gs-option--active {
  background: rgb(var(--v-theme-on-surface) / 0.06);
}
.gs-option-tile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: rgb(var(--v-theme-primary) / 0.13);
  color: rgb(var(--v-theme-primary));
}
.gs-option-icon {
  flex: none;
  width: 20px;
  height: 20px;
}
@keyframes gs-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
.gs-option-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gs-option-sub {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  opacity: 0.6;
}
.gs-option-docs {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
}
.gs-option-docs-icon {
  width: 14px;
  height: 14px;
}
.gs-recent-clear {
  min-height: 44px;
  margin: -12px 0;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: 0;
  text-transform: none;
  cursor: pointer;
}
.gs-pin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 44px;
  height: 44px;
  margin: -8px -8px -8px 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  opacity: 0.65;
  cursor: pointer;
}
.gs-pin--on {
  opacity: 1;
  color: rgb(var(--v-theme-primary));
}
.gs-recent-clear:focus-visible,
.gs-pin:focus-visible,
.gs-empty-ai:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.gs-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px 16px;
  text-align: center;
  animation: gs-rise 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gs-empty-icon {
  width: 32px;
  height: 32px;
  opacity: 0.4;
}
.gs-empty-title {
  margin: 0;
  font-weight: 600;
}
.gs-empty-hint {
  margin: 0;
  font-size: 14px;
  opacity: 0.7;
}
.gs-empty-ai {
  min-height: 44px;
  margin-top: 8px;
  padding: 0 16px;
  border: 0;
  border-radius: 8px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font: inherit;
  cursor: pointer;
}
.gs-status {
  margin: 0;
  padding: 8px;
  font-size: 14px;
  opacity: 0.8;
}
.gs-status--error {
  color: rgb(var(--v-theme-error-ink));
  opacity: 1;
}
.gs-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.gs-ai-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.gs-ai-title {
  font-weight: 600;
}
.gs-ai-question {
  width: 100%;
  resize: none;
  padding: 12px;
  border: 1px solid rgb(var(--v-theme-on-surface) / 0.24);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 16px;
}
.gs-ai-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.gs-ai-hint {
  flex: 1;
  font-size: 12px;
  opacity: 0.6;
}
.gs-ai-counter {
  font-size: 12px;
}
.gs-ai-counter--over {
  color: rgb(var(--v-theme-error-ink));
}
.gs-send {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 8px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font: inherit;
  cursor: pointer;
}
.gs-send:disabled {
  opacity: 0.4;
  cursor: default;
}
.gs-ai-answer {
  margin: 0;
  padding: 8px;
  overflow-y: auto;
  white-space: pre-wrap;
  line-height: 1.5;
}

/* No visible change on the root itself; the duration only tells Vue how long to keep it mounted. */
.gs-enter-active,
.gs-leave-active {
  transition: opacity 320ms;
}
/* The blur and the dim ease in on the same curve and clock as the panel, so the
   backdrop and the palette arrive as one motion (CORE-371). */
.gs-scrim {
  transition:
    background-color 320ms cubic-bezier(0.22, 1, 0.36, 1),
    backdrop-filter 320ms cubic-bezier(0.22, 1, 0.36, 1),
    -webkit-backdrop-filter 320ms cubic-bezier(0.22, 1, 0.36, 1);
}
.gs-enter-from .gs-scrim,
.gs-leave-to .gs-scrim {
  background-color: rgb(0 0 0 / 0);
  backdrop-filter: blur(0);
  -webkit-backdrop-filter: blur(0);
}
.gs-enter-active .gs-panel,
.gs-leave-active .gs-panel {
  transition:
    transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.gs-enter-from .gs-panel,
.gs-leave-to .gs-panel {
  opacity: 0;
  transform: translate(-50%, -10px) scale(0.96);
}
.gs-root--phone.gs-enter-from .gs-panel,
.gs-root--phone.gs-leave-to .gs-panel {
  transform: translateY(100%);
}
/* Closing is quick: the app behind recovers its brightness and loses the blur at once, instead of
   staying blurred after the panel has gone (CORE-390). Opening keeps the slower 320ms. */
.gs-leave-active {
  transition-duration: 140ms;
}
.gs-leave-active .gs-scrim {
  transition-duration: 100ms, 60ms, 60ms;
  transition-timing-function: ease-out;
}
.gs-leave-active .gs-panel {
  transition-duration: 140ms, 100ms;
  transition-timing-function: ease-out;
}
@media (prefers-reduced-motion: reduce) {
  .gs-scrim,
  .gs-enter-active .gs-panel,
  .gs-leave-active .gs-panel {
    transition: opacity 80ms linear;
  }
  .gs-root .gs-panel,
  .gs-panel::before,
  .gs-panel::after,
  .gs-option,
  .gs-empty,
  .gs-root--phone .gs-box::before,
  .gs-root--phone .gs-ai::before {
    animation: none !important;
  }
  .gs-body,
  .gs-row-move,
  .gs-row-leave-active {
    transition: none;
  }
  .gs-enter-from .gs-panel,
  .gs-leave-to .gs-panel,
  .gs-root--phone.gs-enter-from .gs-panel,
  .gs-root--phone.gs-leave-to .gs-panel {
    transform: none;
  }
}
</style>
