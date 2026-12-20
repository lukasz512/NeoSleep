/**
 * Runs the per-user state resets (utils/sessionReset.ts, CORE-653) when the
 * signed-in user goes away or changes. An initial "no user" (a page reload
 * before the session is restored) does not reset: there is nothing stale yet.
 */
import { watch } from "vue";
import { useAuthStore } from "../stores/auth";
import { runSessionReset } from "../utils/sessionReset";

export function setupSessionStateReset(): void {
  const authStore = useAuthStore();
  let lastUserId: string | null = null;

  watch(
    () => authStore.user?.id ?? null,
    (userId) => {
      if (lastUserId && userId !== lastUserId) runSessionReset();
      lastUserId = userId;
    },
    // sync: the reset must land before the router renders the next screen.
    { immediate: true, flush: "sync" },
  );
}
