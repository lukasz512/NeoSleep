import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** CORE-566: one skeleton for loading, one component for "nothing to show", one calm entrance. */
const repo = join(__dirname, "../../../..");
const read = (path: string) => readFileSync(join(repo, path), "utf-8");

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return vueFiles(full);
    return full.endsWith(".vue") ? [full] : [];
  });
}

const stateView = read("packages/ui/src/components/AppStateView.vue");

describe("calm view states", () => {
  it("@CORE-566 AC6 a page that loads shows the skeleton, not a spinner", () => {
    const loading = read("apps/pwa/src/components/AppLoadingState.vue");
    expect(loading).toContain("<AppSkeletonLines");
    expect(loading).not.toMatch(/AppSpinner|VProgressCircular/);
    for (const file of vueFiles(join(repo, "apps/pwa/src/views"))) {
      // The sign-in callback is a redirect hop, not a page.
      if (file.endsWith("AuthCallbackView.vue")) continue;
      expect(readFileSync(file, "utf-8"), file).not.toMatch(/<(AppSpinner|VProgressCircular|v-progress-circular)\b/);
    }
  });

  it("@CORE-566 AC7 empty, no-results and error states come from AppStateView and fade in once", () => {
    for (const name of ["AppEmptyState", "AppErrorState", "AppNoResultsState", "AppDataTable"]) {
      expect(read(`apps/pwa/src/components/${name}.vue`), name).toContain("<AppStateView");
    }
    for (const path of ["apps/pwa/src/components/AppEntityList.vue", "apps/pwa/src/views/PresentationsView.vue"]) {
      expect(read(path), path).toContain("<AppNoResultsState");
    }
    expect(stateView.match(/animation:/g)).toHaveLength(1);
    expect(stateView).not.toMatch(/icon-pop|icon-draw|fade-up/);
  });

  it("@CORE-566 AC8 with reduced motion the states only change opacity", () => {
    expect(stateView).toMatch(/@keyframes app-state-view-in \{\s*from \{\s*opacity: 0;\s*\}\s*to \{\s*opacity: 1;\s*\}\s*\}/);
    const css = read("apps/pwa/src/components/AppEntityList.css");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.app-entity-list-swap-enter-from \{\s*transform: none;/);
  });
});
