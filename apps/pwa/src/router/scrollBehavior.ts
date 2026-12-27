import type { RouterScrollBehavior } from "vue-router";

/**
 * CORE-675: Back/forward restores the saved scroll position; a fresh
 * navigation starts at the top. The page scrolls on the window.
 */
export const pageScrollBehavior: RouterScrollBehavior = (to, from, savedPosition) => {
  if (savedPosition) return savedPosition;
  if (to.path === from.path) return false;
  return { top: 0 };
};
