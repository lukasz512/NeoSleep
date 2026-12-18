import { nextTick, onScopeDispose, ref, watch, type Ref } from "vue";

/** The open record's name, set by the detail layout; empty on list screens. */
export const recordScreenTitle = ref("");

/* The title lands in browser history and window lists, so it never names a patient or a lead. */
const UNNAMED_RECORDS = /^\/(patients|leads)\//;

/**
 * CORE-562: one title per screen ("record · module · app", WCAG 2.4.2) and, on a screen change,
 * focus moves to the new content instead of staying on the control left behind (WCAG 2.4.3).
 * The app part is whatever index.html ships, so a white-label build keeps its own name.
 */
export function useScreenTitle(moduleTitle: Readonly<Ref<string>>, path: Readonly<Ref<string>>): void {
  const appName = document.title;
  // Leaving the app shell (logout) gives the plain name back to the public screens.
  onScopeDispose(() => (document.title = appName));

  watch(
    [recordScreenTitle, moduleTitle, path],
    ([record, module, current]) => {
      const named = UNNAMED_RECORDS.test(current) ? "" : record;
      document.title = [named, module, appName].filter(Boolean).join(" · ");
    },
    { immediate: true },
  );

  watch(path, async (_next, previous) => {
    // The first navigation resolves from "/": leave focus where the browser put it.
    if (previous === "/") return;
    await nextTick();
    document.getElementById("main-content")?.focus({ preventScroll: true });
  });
}
