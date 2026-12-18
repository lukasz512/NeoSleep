/**
 * Registry of per-user client state (CORE-653). Anything that lives at module
 * level or in a Pinia store and holds one user's data registers its reset here,
 * next to the state itself; the auth session runs them all when the user signs
 * out or a different user signs in. Without it the SPA navigation to /login
 * leaves the previous user's state in memory until a full reload.
 */
const resets = new Set<() => void>();

/** Registers a reset; returns an unregister function (used by tests). */
export function onSessionReset(reset: () => void): () => void {
  resets.add(reset);
  return () => resets.delete(reset);
}

let generation = 0;

/**
 * Counts resets. An async load captures it before its await and drops its
 * result when it changed, so a response that lands after sign-out cannot
 * refill state the reset just emptied.
 */
export function sessionGeneration(): number {
  return generation;
}

/** Runs every registered reset. One failing reset never blocks the others. */
export function runSessionReset(): void {
  generation += 1;
  for (const reset of resets) {
    try {
      reset();
    } catch (err) {
      console.error("session reset failed", err);
    }
  }
}
