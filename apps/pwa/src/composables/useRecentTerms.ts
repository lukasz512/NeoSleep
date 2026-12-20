import { computed, ref, watch } from "vue";
import { useAuthStore } from "../stores/auth";
import { onSessionReset } from "../utils/sessionReset";

/** CORE-664: the last searches typed on the phone, kept on this device only, per user. */
export const MAX_RECENT_TERMS = 5;
const PREFIX = "neo.searchTerms.";

function read(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((e): e is string => typeof e === "string" && e.trim() !== "").slice(0, MAX_RECENT_TERMS) : [];
  } catch {
    return [];
  }
}

function write(key: string, terms: string[]): void {
  try {
    if (terms.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(terms));
  } catch {
    // benign: storage blocked, the history just is not kept
  }
}

/** CORE-653: on sign-out or a user switch no typed name stays on the device, whoever it was stored for. */
onSessionReset(() => {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // benign: storage blocked
  }
});

export function useRecentTerms() {
  const auth = useAuthStore();
  const storageKey = (): string | null => (auth.user?.id ? `${PREFIX}${auth.user.id}` : null);
  const terms = ref<string[]>([]);

  function load(): void {
    const key = storageKey();
    terms.value = key ? read(key) : [];
  }
  load();

  watch(
    () => auth.user?.id,
    (id, previous) => {
      // Logout: typed names (often patients) do not stay on the device.
      if (previous && !id) write(`${PREFIX}${previous}`, []);
      load();
    },
  );

  /** Newest first; the same text, whatever its case, moves to the top instead of duplicating. */
  function add(term: string): void {
    const text = term.trim();
    if (!text) return;
    terms.value = [text, ...terms.value.filter((t) => t.toLowerCase() !== text.toLowerCase())].slice(0, MAX_RECENT_TERMS);
    const key = storageKey();
    if (key) write(key, terms.value);
  }

  function clear(): void {
    terms.value = [];
    const key = storageKey();
    if (key) write(key, []);
  }

  return { terms: computed(() => terms.value), add, clear };
}
