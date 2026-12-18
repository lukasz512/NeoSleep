import { onMounted, onUnmounted, ref, type Ref } from "vue";

/** CORE-351 / NEO-309: the magnifier's one "there is AI under here" sparkle after login. */
export type SearchHintState = "idle" | "intro";

/**
 * The sparkle must start once the login orbs are gone and the shell has entered:
 * orbs exit 1400 ms + AppShell ENTER_TOTAL_DURATION 1150 ms + two paint frames ≈ 2600 ms,
 * plus a 600 ms beat so the eye has landed on the header.
 */
export const HINT_START_DELAY_MS = 3200;
export const INTRO_DURATION_MS = 3200;

interface Options {
  /** Keys the once-per-login-session intro, so a different user on the same tab sees it again. */
  userId: () => string | undefined;
  reducedMotion: () => boolean;
  /** True while the palette is open: nothing animates behind it. */
  paused: () => boolean;
}

function introKey(userId: string | undefined): string {
  return `neo.searchIntro.${userId ?? "anon"}`;
}

function alreadyPlayed(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markPlayed(key: string): void {
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    // benign: storage blocked, the intro may replay
  }
}

export function useSearchHint(options: Options): { state: Ref<SearchHintState> } {
  const state = ref<SearchHintState>("idle");
  let startTimer: number | undefined;
  let endTimer: number | undefined;

  onMounted(() => {
    const key = introKey(options.userId());
    startTimer = window.setTimeout(() => {
      if (options.reducedMotion() || options.paused() || alreadyPlayed(key)) return;
      markPlayed(key);
      state.value = "intro";
      endTimer = window.setTimeout(() => {
        state.value = "idle";
      }, INTRO_DURATION_MS);
    }, HINT_START_DELAY_MS);
  });

  onUnmounted(() => {
    window.clearTimeout(startTimer);
    window.clearTimeout(endTimer);
  });

  return { state };
}
