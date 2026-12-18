/**
 * The work board's filters (team, Claude sessions, labels, sort) and their copy in the URL
 * (CORE-219, CORE-336). The refs are the source of truth for the screen; the URL is written
 * from them one replace at a time, always from the latest values and the latest route, so a
 * slow navigation can never land after a newer one and put an old filter back.
 */
import { onScopeDispose, ref, watch, type Ref } from "vue";
import { useRoute, useRouter, type LocationQuery } from "vue-router";
import { ALL_TEAMS } from "./useWorkBoard";
import type { WorkBoardSort } from "../types/workBoard";

export interface WorkBoardFilters {
  team: Ref<string>;
  sessionsOnly: Ref<boolean>;
  selectedLabels: Ref<string[]>;
  /** Email of the assignee to show, "" for everyone (CORE-195). */
  assignee: Ref<string>;
  sort: Ref<WorkBoardSort>;
  /** Merges keys into the URL query (undefined removes a key), queued behind earlier writes. */
  patchQuery: (patch: Record<string, string | string[] | undefined>) => void;
  /** Resolves once every URL write queued so far has finished. */
  urlSettled: () => Promise<void>;
}

export function queryList(value: LocationQuery[string] | undefined): string[] {
  return (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === "string" && v !== "");
}

export function useWorkBoardFilters(): WorkBoardFilters {
  const route = useRoute();
  const router = useRouter();
  const team = ref<string>(queryList(route.query.team)[0] ?? ALL_TEAMS);
  const sessionsOnly = ref(route.query.sessions === "1");
  const selectedLabels = ref<string[]>(queryList(route.query.labels));
  const assignee = ref<string>(queryList(route.query.assignee)[0] ?? "");
  const sort = ref<WorkBoardSort>(route.query.sort === "label" ? "label" : "priority");

  let queue: Promise<unknown> = Promise.resolve();
  type Patch = Record<string, string | string[] | undefined>;
  let disposed = false;
  onScopeDispose(() => {
    disposed = true;
  });
  function enqueue(build: () => Patch): void {
    // A write that finds the view gone, or the router off any route, has nothing to update; a
    // failed write is dropped so it can neither reject unhandled nor block the writes after it.
    queue = queue
      .then(() => {
        const current = router.currentRoute.value;
        if (disposed || current.matched.length === 0) return;
        return router.replace({ query: { ...current.query, ...build() } });
      })
      .catch(() => {
        // benign: the URL copy is best effort, the refs stay the source of truth
      });
  }
  function patchQuery(patch: Patch): void {
    enqueue(() => patch);
  }
  // The values are read when the write runs, not when the watcher fires, so the last write wins.
  watch([team, selectedLabels, sessionsOnly, assignee, sort], () => {
    enqueue(() => ({
      team: team.value === ALL_TEAMS ? undefined : team.value,
      labels: selectedLabels.value.length ? selectedLabels.value : undefined,
      sessions: sessionsOnly.value ? "1" : undefined,
      assignee: assignee.value || undefined,
      sort: sort.value === "label" ? "label" : undefined,
    }));
  });

  return { team, sessionsOnly, selectedLabels, assignee, sort, patchQuery, urlSettled: () => queue.then(() => undefined) };
}
