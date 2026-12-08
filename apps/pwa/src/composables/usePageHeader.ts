import { computed, inject, provide, ref, type InjectionKey, type Ref } from "vue";

/** CORE-413: 0 at the top of the page, 1 once scrolled past `range` px; drives the header's `--p` CSS variable. */
export function pageHeaderProgress(scrollTop: number, range = 48): number {
  return Math.min(1, Math.max(0, scrollTop / range));
}

/**
 * The desktop page header (NEO-55): AppLayout renders one row at the top of
 * the content card — [back arrow] + module icon + title — plus an empty slot
 * on its right, which the current view fills via <Teleport> with its own
 * controls (a list's search/filter toolbar, a detail view's actions), so
 * title and controls share one row instead of stacking.
 *
 * NEO-108/113: phones have the same row (the card's first line), and views
 * teleport into it there too.
 */
export const PAGE_HEADER_ACTIONS_ID = "layout-page-actions";

/**
 * Whether AppLayout shows its page-header row. Hidden while a detail view shows
 * its own record header (NEO-56), and on phones for a route whose view draws
 * its own header there (`meta.phoneOwnHeader`, CORE-129: Calendario's glass bar).
 */
export function isPageHeaderVisible(opts: { recordHeaderClaimed: boolean; isMobile: boolean; routeMeta: Record<PropertyKey, unknown> }): boolean {
  if (opts.recordHeaderClaimed) return false;
  return !(opts.isMobile && opts.routeMeta.phoneOwnHeader === true);
}

const PAGE_HEADER_ACTIVE: InjectionKey<Ref<boolean>> = Symbol("pageHeaderActive");

/** AppLayout: whether the desktop page-header slot is currently shown. */
export function providePageHeader(active: Ref<boolean>): void {
  provide(PAGE_HEADER_ACTIVE, active);
}

/**
 * A component that claims the page header for its own subtree only calls
 * this after reading its own state — nested lists/panels further down (e.g.
 * OrganizationPractitionersPanel inside a detail view) must stay inline.
 */
export function releasePageHeaderForDescendants(): void {
  provide(PAGE_HEADER_ACTIVE, ref(false));
}

const RECORD_HEADER_CLAIM: InjectionKey<Ref<boolean>> = Symbol("recordHeaderClaim");

/**
 * AppLayout: true while a detail view shows its own record header (NEO-56,
 * ItemDetailLayout) — that header's tile + "MODULE ›" eyebrow + name replaces
 * the desktop "← <Module>" page-header row, so AppLayout hides the row.
 */
export function provideRecordHeaderClaim(): Ref<boolean> {
  const claim = ref(false);
  provide(RECORD_HEADER_CLAIM, claim);
  return claim;
}

/** ItemDetailLayout: set to true while its record header is shown. A no-op ref outside AppLayout (tests). */
export function useRecordHeaderClaim(): Ref<boolean> {
  return inject(RECORD_HEADER_CLAIM, ref(false));
}

/**
 * NEO-113: what a view's teleported toolbar needs to know about the header row
 * it sits in, on phones — the title element (to tell whether the module name
 * is being cut, see AppEntityList's fold into "⋯"), and a flag the toolbar
 * raises while its search takes the whole row, so AppLayout fades the title.
 *
 * NEO-152: `subtitle` is the quiet line under a list's title on desktop
 * ("128 records"). null = this view has none (no line at all); "" = a list
 * that is still loading (the line keeps its height with a placeholder, so
 * nothing below it moves when the count arrives).
 */
export interface PageHeaderRow {
  title: Ref<HTMLElement | null>;
  searchTakesRow: Ref<boolean>;
  subtitle: Ref<string | null>;
}

const PAGE_HEADER_ROW: InjectionKey<PageHeaderRow> = Symbol("pageHeaderRow");

function inertRow(): PageHeaderRow {
  return { title: ref(null), searchTakesRow: ref(false), subtitle: ref(null) };
}

/** AppLayout: the header row's title element, search-open flag and subtitle. */
export function providePageHeaderRow(): PageHeaderRow {
  const row = inertRow();
  provide(PAGE_HEADER_ROW, row);
  return row;
}

/** A view's toolbar in the header row. Inert refs outside AppLayout (tests). */
export function usePageHeaderRow(): PageHeaderRow {
  return inject(PAGE_HEADER_ROW, inertRow, true);
}

/** Props for a <Teleport> into the page header; disabled outside AppLayout (tests). */
export function usePageHeaderTeleport() {
  const active = inject(PAGE_HEADER_ACTIVE, ref(false));
  return {
    to: `#${PAGE_HEADER_ACTIONS_ID}`,
    disabled: computed(() => !active.value),
  };
}
