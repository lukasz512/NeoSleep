import { computed, ref, watch } from "vue";
import { useAuthStore } from "../stores/auth";

/** NEO-309: the last results the user opened, kept on this device only. */
export const MAX_RECENTS = 3;
export const MAX_PINNED = 1;

export interface RecentEntry {
  /** Stable row key, e.g. `patient-<id>`. */
  key: string;
  kind: "patient" | "practitioner" | "organization";
  id: string;
  label: string;
  sublabel: string;
  pinned: boolean;
}

const PREFIX = "neo.searchRecents.";

function read(key: string): RecentEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    // Stored JSON is untrusted: keep only well-formed entries of a known kind.
    return parsed.filter(
      (e): e is RecentEntry =>
        typeof e === "object" &&
        e !== null &&
        typeof e.key === "string" &&
        typeof e.id === "string" &&
        typeof e.label === "string" &&
        typeof e.sublabel === "string" &&
        (e.kind === "patient" || e.kind === "practitioner" || e.kind === "organization"),
    );
  } catch {
    return [];
  }
}

function write(key: string, entries: RecentEntry[]): void {
  try {
    if (entries.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // benign: storage blocked, the history just is not kept
  }
}

/** One pinned entry first, then at most MAX_RECENTS unpinned ones, order kept. */
function normalise(entries: RecentEntry[]): RecentEntry[] {
  const pinned = entries.filter((e) => e.pinned).slice(0, MAX_PINNED);
  const rest = entries
    .filter((e) => !pinned.includes(e))
    .map((e) => ({ ...e, pinned: false }))
    .slice(0, MAX_RECENTS);
  return [...pinned, ...rest];
}

export function useSearchRecents() {
  const auth = useAuthStore();
  const storageKey = (): string | null => (auth.user?.id ? `${PREFIX}${auth.user.id}` : null);
  const entries = ref<RecentEntry[]>([]);

  function load(): void {
    const key = storageKey();
    entries.value = key ? normalise(read(key)) : [];
  }
  load();

  watch(
    () => auth.user?.id,
    (id, previous) => {
      // Logout: nothing patient-related stays behind on the device.
      if (previous && !id) write(`${PREFIX}${previous}`, []);
      load();
    },
  );

  function commit(next: RecentEntry[]): void {
    entries.value = normalise(next);
    const key = storageKey();
    if (key) write(key, entries.value);
  }

  /** Newest first; a repeated name moves to the top instead of duplicating. */
  function add(entry: Omit<RecentEntry, "pinned">): void {
    // Same record only: two different people with one name stay separate (the key is kind + id).
    const sameName = (e: RecentEntry): boolean => e.key === entry.key;
    const previous = entries.value.find(sameName);
    const others = entries.value.filter((e) => !sameName(e));
    const fresh: RecentEntry = { ...entry, pinned: previous?.pinned ?? false };
    commit(fresh.pinned ? [fresh, ...others] : [...others.filter((e) => e.pinned), fresh, ...others.filter((e) => !e.pinned)]);
  }

  /** Pins one entry (the previous pin drops back to a plain recent) or unpins it. */
  function togglePin(key: string): void {
    const target = entries.value.find((e) => e.key === key);
    if (!target) return;
    const pin = !target.pinned;
    commit(entries.value.map((e) => ({ ...e, pinned: e.key === key ? pin : pin ? false : e.pinned })));
  }

  function clear(): void {
    commit([]);
  }

  return { recents: computed(() => entries.value), add, togglePin, clear };
}
