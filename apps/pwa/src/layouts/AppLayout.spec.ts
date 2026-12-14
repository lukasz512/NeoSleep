import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import en from "@i18n/en.json";
import { navRoutesForRole, homePathForRole } from "../router/routes";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const APP_MODULE_ROUTES = [
  "dashboard", "leads", "calendar", "hcp", "hco", "patients", "presentations", "users",
  "sleep-studies", "treatment-plans", "resources", "territories",
] as const;

/** Combined source of AppLayout.vue and all layout components (for markup/CSS assertions). */
function getLayoutSource(): string {
  const layoutPath = path.resolve(__dirname, "AppLayout.vue");
  const componentsDir = path.resolve(__dirname, "components");
  const sources: string[] = [readFileSync(layoutPath, "utf-8")];
  try {
    const entries = readdirSync(componentsDir);
    for (const name of entries) {
      if (name.endsWith(".vue")) {
        sources.push(readFileSync(path.join(componentsDir, name), "utf-8"));
      }
    }
  } catch {
    // no components dir
  }
  return sources.join("\n");
}

describe("AppLayout", () => {
  describe("accessibility (keyboard and screen readers)", () => {
    it("has skip link to main content for keyboard and screen reader users", () => {
      const source = getLayoutSource();
      expect(source).toContain("layout-skip-link");
      expect(source).toMatch(/href=["']#main-content["']/);
      expect(source).toContain("layout.skipToMain");
    });

    it("main content has id for skip target and screen readers", () => {
      const source = getLayoutSource();
      expect(source).toMatch(/id=["']main-content["']/);
    });

    it("skip link is visually hidden until focused (position and transform)", () => {
      const source = getLayoutSource();
      expect(source).toMatch(/\.layout-skip-link\s*\{[\s\S]*?position:\s*absolute/);
      expect(source).toMatch(/\.layout-skip-link:focus\s*\{[\s\S]*?transform:\s*translateY\(0\)/);
    });

    it("skip link supports keyboard (Enter key) and scrolls/focuses main into view", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).toMatch(/@keydown\.enter\.prevent/);
      const composableSource = readFileSync(path.resolve(__dirname, "../composables/useLayoutState.ts"), "utf-8");
      expect(composableSource).toContain("scrollIntoView");
      expect(composableSource).toMatch(/scrollIntoView\s*\(\s*\{\s*behavior:\s*["']smooth["']/);
      expect(composableSource).toContain("el.focus(");
    });
  });

  describe("shared AppShell (packages/ui) drives the responsive chrome", () => {
    it("AppLayout uses the shared AppShell component, not a hand-rolled drawer/appbar", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).toMatch(/import \{[^}]*\bAppShell\b[^}]*\} from "@ui"/);
      expect(appLayoutSource).toContain("<AppShell");
    });

    it("passes the role-filtered nav list into AppShell for the mobile bottom bar", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).toContain(":nav-items=\"phoneNavItems\"");
      expect(appLayoutSource).toContain("useVisibleNavRoutes");
    });

    // body below it become visually indistinguishable.
    it("app bar has an explicit surface color so it doesn't blend into the body background in dark mode", () => {
      const appShellSource = readFileSync(
        path.resolve(__dirname, "../../../../packages/ui/src/components/AppShell.vue"),
        "utf-8",
      );
      // NEO-85: a CSS variable instead of a Vuetify `color` prop, so the app can
      // tint it from the tenant's runtime primary (AppLayout sets it to the desk).
      expect(appShellSource).toMatch(
        /\.app-shell__bar,\s*\.app-shell__nav\s*{[^}]*background:\s*var\(--app-shell-chrome-fill\)/,
      );
      expect(appShellSource).toMatch(/--app-shell-chrome-fill:\s*var\(--app-shell-chrome, rgb\(var\(--v-theme-surface-container-low\)\)\)/);
      const layoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(layoutSource).toMatch(/--app-shell-chrome:\s*var\(--pwa-desk\)/);
    });

    it("routed content is a paper sheet on the desk (NEO-85 record stack)", () => {
      const layoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(layoutSource).toMatch(/<AppShell[\s\S]*?\bsheet\b[\s\S]*?>/);
      expect(layoutSource).toMatch(/\.layout-main__inner\s*{[^}]*background:\s*var\(--glass-sheet-sheen\), var\(--glass-surface\)[^}]*backdrop-filter:\s*var\(--glass-blur\)[^}]*box-shadow:\s*var\(--glass-sheet-rim\)/);
    });
  });

  describe("sidebar nav icons and role-based visibility", () => {
    it("nav icons are inline SVG with viewBox and currentColor so they inherit link color", () => {
      const appIconSource = readFileSync(path.resolve(__dirname, "../components/AppIcon.vue"), "utf-8");
      expect(appIconSource).toContain('viewBox="0 0 24 24"');
      expect(appIconSource).toContain('stroke="currentColor"');
      const navLinksSource = readFileSync(path.resolve(__dirname, "components/AppNavLinks.vue"), "utf-8");
      expect(navLinksSource).toContain("layout-app__nav-icon");
    });

    // /presentations is admin-only (CORE-489), so no other role lists it. /dashboard is admin-only (2026-09-26) — every other
    // role's first entry (and home, see homePathForRole) is its first remaining module.
    it("@NEO-291 AC1 rep sees every core module (leads, hcp, hco, patients, calendar, resources) but not users, sleep-studies, treatment-plans, or territories", () => {
      const expectedPaths = ["/leads", "/hcp", "/hco", "/patients", "/calendar", "/resources"];
      expect(navRoutesForRole("rep").map((r) => r.path)).toEqual(expectedPaths);
    });

    it("manager sees users management, leads, sleep studies (NEO-83), treatment plans and documents and territories (NEO-266)", () => {
      const expectedPaths = [
        "/leads", "/hcp", "/hco", "/patients", "/calendar", "/inbox", "/sleep-studies",
        "/treatment-plans", "/resources", "/users", "/documents", "/territories",
      ];
      expect(navRoutesForRole("manager").map((r) => r.path)).toEqual(expectedPaths);
    });

    it("kam and msl see leads, hcp, hco, patients, calendar, resources but not users (same field-force access as rep)", () => {
      const expectedPaths = ["/leads", "/hcp", "/hco", "/patients", "/calendar", "/resources"];
      expect(navRoutesForRole("kam").map((r) => r.path)).toEqual(expectedPaths);
      expect(navRoutesForRole("msl").map((r) => r.path)).toEqual(expectedPaths);
    });

    it("@CORE-489 AC1 admin always sees every nav item (Presentations included), including leads, documents, and territories (isRoleAllowed bypasses role restrictions for admin)", () => {
      const expectedPaths = [
        "/dashboard", "/leads", "/hcp", "/hco", "/patients", "/calendar", "/inbox", "/sleep-studies",
        "/treatment-plans", "/presentations", "/resources", "/users", "/documents", "/territories", "/issues", "/platform/board",
      ];
      expect(navRoutesForRole("admin").map((r) => r.path)).toEqual(expectedPaths);
    });

    it("NeoCRM support sees calendar, resources, documents, reports and the work board — nothing with patient or user records (CORE-197)", () => {
      const expectedPaths = ["/calendar", "/resources", "/documents", "/issues", "/platform/board"];
      expect(navRoutesForRole("support").map((r) => r.path)).toEqual(expectedPaths);
      expect(homePathForRole("support")).toBe("/calendar");
    });

    it("only the work board is platformOnly — useVisibleNavRoutes hides it from tenant admins (CORE-177)", () => {
      expect(navRoutesForRole("admin").filter((r) => r.platformOnly).map((r) => r.path)).toEqual(["/platform/board"]);
    });

    it("doctor sees the Panel, patients, the clinical aggregates, calendar, and resources — never leads, hcp, hco, or users", () => {
      const expectedPaths = ["/dashboard", "/patients", "/calendar", "/inbox", "/sleep-studies", "/treatment-plans", "/resources"];
      expect(navRoutesForRole("doctor").map((r) => r.path)).toEqual(expectedPaths);
    });
  });

  describe("header module title", () => {
    it("i18n has title key for each app module route so header can show module name above the line", () => {
      const messages = en as Record<string, string>;
      for (const routeName of APP_MODULE_ROUTES) {
        const key = `user.${routeName}.title`;
        expect(messages[key], `missing i18n key: ${key}`).toBeDefined();
        expect(typeof messages[key]).toBe("string");
        expect(messages[key].length).toBeGreaterThan(0);
      }
    });

    it("header derives module title from the current route (useRoute), not a prop", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).toContain("useRoute()");
      expect(appLayoutSource).toContain("navTitleKey(name)");
      expect(appLayoutSource).not.toContain(":route-name=");
    });
  });

  describe("admin-only controls", () => {
    it("theme panel feature (Theme & style editor) has been fully removed, not just hidden", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).not.toContain("ThemePanel");
      expect(appLayoutSource).not.toContain("themePanel");
      const componentsDir = path.resolve(__dirname, "components");
      expect(readdirSync(componentsDir)).not.toContain("ThemePanel.vue");
    });
  });

  // NEO-55: logo top-left of the full-width app bar (desktop only), account
  // top-right (both breakpoints), module title in the content card's own
  // header row on desktop, no hamburger/mobile drawer — bottom bar + "More".
  describe("NEO-55 — app bar, page header and mobile navigation", () => {
    const readLayout = () => readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
    const readShell = () =>
      readFileSync(path.resolve(__dirname, "../../../../packages/ui/src/components/AppShell.vue"), "utf-8");
    const slotBlock = (source: string, slot: string) => {
      const start = source.indexOf(`<template #${slot}`);
      return source.slice(start, source.indexOf("\n      </template>", start));
    };

    // NEO-108: the logo is back on phones (smaller, folding into its O when
    // the bar's icons need the room); the back arrow moved into the card.
    it("app bar's leading slot renders the logo on both breakpoints, never a back arrow", () => {
      const block = slotBlock(readLayout(), "app-bar-start");
      expect(block).toMatch(/<div class="layout-appbar__brand">\s*<AppLogo\s+ref="barLogo"/);
      expect(block).not.toContain('v-if="!isMobile"');
      expect(block).toContain(':height="isMobile ? MOBILE_LOGO_HEIGHT : DESKTOP_LOGO_HEIGHT"');
      expect(block).toContain(':folded="logoFolded"');
      expect(block).not.toContain('name="arrow-left"');
    });

    it("the folded logo is the avatar's size, and folding is measured from the bar, not a breakpoint", () => {
      const layout = readLayout();
      expect(slotBlock(layout, "app-bar-start")).toContain(':mark-size="AVATAR_SIZE"');
      // CORE-114: the bar avatar is AppAvatar, carrying the user's role badge.
      expect(slotBlock(layout, "app-bar-actions")).toMatch(/<AppAccountButton[^>]*:role="user\.roleKey"[^>]*:avatar-size="AVATAR_SIZE"/);
      // The DEV badge after the logo counts towards the room the logo needs.
      expect(layout).toMatch(/useBarLogoFit\(barLogo, barActions, wordmarkWidth, isMobile, \{ el: envBadge, gap: BRAND_GAP \}\)/);
      expect(slotBlock(layout, "app-bar-actions")).toContain('ref="barActions"');
    });

    it("the logo is no longer rendered inside the side menu or on the right of the app bar", () => {
      const shell = readShell();
      expect(shell).not.toContain('<slot name="logo"');
      expect(shell).not.toContain("app-shell__bar-logo");
      expect(shell).toContain('<slot name="app-bar-start"');
    });

    it("the account menu lives in the app bar's actions slot and grows out of the avatar button (NEO-102, NEO-122)", () => {
      const layout = readLayout();
      const block = slotBlock(layout, "app-bar-actions");
      expect(block.match(/<AppUserMenuPanel\b/g)).toHaveLength(1);
      expect(block).toMatch(/<AppAccountMenu v-model:open="menuOpen" :mobile="isMobile"/);
      // the trigger is AppAccountButton (CORE-131), which carries the motion marks
      expect(block).toMatch(/<AppAccountButton[\s\S]*?:expanded="accountMenuOpen"/);
      expect(block).toContain("user.initials");
      expect(block).toContain(':can-change-password="user.canChangePassword"');
      expect(block).toContain(':version="appVersion.version"');
      // Name + role next to the avatar on desktop only (compact on phones).
      expect(block).toContain(':compact="isMobile"');
    });

    it("the drawer footer holds only the collapse toggle — no version label (moved to the account menu, NEO-102), no account button", () => {
      const block = slotBlock(readLayout(), "drawer-footer");
      expect(block).toContain("toggleSidebar");
      expect(block).not.toContain("appVersion");
      expect(block).not.toContain("AppUserMenuPanel");
      expect(block).not.toContain("VAvatar");
    });

    it("the collapse toggle is hidden behind SIDEBAR_COLLAPSE_ENABLED (off for now)", () => {
      const block = slotBlock(readLayout(), "drawer-footer");
      expect(block).toMatch(/v-if="SIDEBAR_COLLAPSE_ENABLED"\s+class="layout-nav-footer"/);
    });

    it("the account button never locks while a request is in flight (only view controls do)", () => {
      const block = slotBlock(readLayout(), "app-bar-actions");
      expect(block).toContain("<AppAccountButton");
      const button = readFileSync(path.resolve(__dirname, "components/AppAccountButton.vue"), "utf-8");
      expect(button).toMatch(/class="layout-user-btn"[\s\S]*?ignore-global-loading/);
    });

    it("no role-preview select or theme panel sneaks into the app bar", () => {
      const source = readLayout();
      expect(source).not.toContain("rolePreview");
      expect(source).not.toContain("VSelect");
    });

    // CORE-4: the bell used to render only on DashboardView (admin-only), so
    // doctors/managers never saw it. It now lives in the global app bar,
    // mounted for the whole authenticated session regardless of role.
    describe("CORE-4 — notification bell in the global app bar", () => {
      it("the bell renders in the app bar's actions slot, directly left of the account menu", () => {
        const layout = readLayout();
        expect(layout).toMatch(/import\s+AppNotificationCenter\s+from\s+"\.\.\/components\/AppNotificationCenter\.vue"/);
        const block = slotBlock(layout, "app-bar-actions");
        expect(block).toMatch(/<AppNotificationCenter\s*\/>\s*<!--[\s\S]*?-->\s*<AppAccountMenu/);
      });

      it("isn't gated behind a role or an admin-only guard — every logged-in role sees it", () => {
        const block = slotBlock(readLayout(), "app-bar-actions");
        const bell = block.match(/<AppNotificationCenter\b[^>]*\/>/)?.[0] ?? "";
        expect(bell).not.toContain("v-if");
        expect(bell).not.toContain("isAdmin");
      });

      it("isn't gated behind isMobile — renders on phone and desktop alike", () => {
        const block = slotBlock(readLayout(), "app-bar-actions");
        const bell = block.match(/<AppNotificationCenter\b[^>]*\/>/)?.[0] ?? "";
        expect(bell).not.toContain("isMobile");
      });

      it("has a 44px touch target, same floor as the account button beside it", () => {
        const bellSource = readFileSync(path.resolve(__dirname, "../components/AppNotificationCenter.vue"), "utf-8");
        expect(bellSource).toMatch(/\.notif-center__bell\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
      });

      it("the app-bar-actions wrapper spaces the bell from the account button on the 4px grid", () => {
        const layout = readLayout();
        expect(layout).toMatch(/\.layout-bar-actions\s*\{[^}]*gap:\s*var\(--space-2, 8px\);/);
      });

      it("DashboardView no longer renders its own copy of the bell (CORE-4 moved it to the global app bar)", () => {
        const dashboardSource = readFileSync(path.resolve(__dirname, "../views/DashboardView.vue"), "utf-8");
        expect(dashboardSource).not.toMatch(/<AppNotificationCenter\b/);
        expect(dashboardSource).not.toMatch(/import\s+AppNotificationCenter\b/);
      });
    });

    it("the unread-notification nav dot pulse animation respects prefers-reduced-motion", () => {
      expect(readLayout()).toContain("prefers-reduced-motion");
    });

    it("page header: back arrow on detail views, module title, and the teleport target for view controls", () => {
      const source = readLayout();
      const header = source.slice(source.indexOf('class="layout-page-header"') - 40, source.indexOf("<RouterView"));
      // NEO-56: hidden while a detail view's record header replaces it —
      // NEO-152: on phones too (no separate "← Module" row there any more).
      expect(source).toMatch(/<div\s+v-show="pageHeaderVisible"\s+class="layout-page-header"/);
      // NEO-113: views teleport into it on phones too, and an open icon search covers it.
      expect(source).toContain("providePageHeader(computed(() => true))");
      expect(source).toContain("'layout-page-header--search': pageHeaderRow.searchTakesRow.value");
      // The rule itself (record header, CORE-129 phone-own-header routes) is tested in usePageHeader.spec.ts.
      expect(source).toMatch(/const pageHeaderVisible = computed\(\(\) =>\s+isPageHeaderVisible\(\{ recordHeaderClaimed: recordHeaderClaim.value/);
      expect(source).toContain("provideRecordHeaderClaim()");
      expect(header).toMatch(/v-if="parentRoute"[\s\S]*?:to="parentRoute"/);
      expect(header).toContain("{{ moduleTitle }}");
      expect(header).toContain(':id="PAGE_HEADER_ACTIONS_ID"');
      expect(source).toContain("providePageHeader(");
    });

    describe("CORE-413 unified sticky page header", () => {
      it("@CORE-413 AC1 the header sticks below the fixed app bar while the page scrolls", () => {
        const source = readLayout();
        expect(source).toMatch(/\.layout-main__inner > \.layout-page-header \{[^}]*position: sticky;[^}]*top: var\(--v-layout-top\)/);
      });

      it("@CORE-413 AC2 the subtitle folds away with the scroll variable", () => {
        const source = readLayout();
        expect(source).toMatch(/\.layout-page-header__subtitle[^{]*\{[^}]*max-height: calc\(/);
        expect(source).toMatch(/\.layout-page-header__subtitle[^{]*\{[^}]*opacity: calc\(1 - var\(--p(, 0)?\)\)/);
      });

      it("@CORE-413 AC3 the title shrinks 28 to 20 px on desktop and 24 to 17 px on phones, driven by --p", () => {
        const source = readLayout();
        expect(source).toContain("pageHeaderProgress(");
        expect(source).toContain("--p");
        expect(source).toMatch(/font-size: calc\(28px - 8px \* var\(--p(, 0)?\)\)/);
        expect(source).toMatch(/font-size: calc\(24px - 7px \* var\(--p(, 0)?\)\)/);
      });

      it("@CORE-413 AC5 on phones the stuck header drops the subtitle and keeps icon, title and actions; Calendar keeps its own header", () => {
        const source = readLayout();
        // The subtitle is not rendered at all on phones (v-if), so no CSS rule is needed to hide it.
        expect(source).toMatch(/v-if="!isMobile && [^"]*pageHeaderRow\.subtitle\.value !== null"/);
        expect(source).not.toMatch(/\.layout-page-header__actions[^{]*\{[^}]*opacity: calc\(1 - var\(--p\)\)/);
      });
    });

    it("the app bar has no title on either breakpoint (NEO-108: it lives in the card)", () => {
      expect(readLayout()).not.toContain("<template #app-bar-title");
    });

    it("detail views show the parent module's title, not the detail route's own", () => {
      const source = readLayout();
      expect(source).toContain("navParentName(name)");
      expect(source).toMatch(/const name = parentName\.value \?\? route\.name/);
    });

    it("AppShell has no hamburger and renders the side menu on desktop only", () => {
      const shell = readShell();
      expect(shell).not.toContain("app-shell__hamburger");
      expect(shell).not.toContain(":temporary");
      expect(shell).toMatch(/<VNavigationDrawer\s+v-if="!mobile"/);
    });

    it("AppShell's bottom bar is the expanding MobileNavPanel: all nav items, first 4 in the bar, More/Close labels from i18n", () => {
      const shell = readShell();
      expect(shell).toMatch(/<MobileNavPanel[\s\S]*?:items="navItems"[\s\S]*?:primary-count="BOTTOM_NAV_ITEM_COUNT"/);
      expect(shell).not.toContain("<VBottomSheet");
      const layout = readLayout();
      expect(layout).toContain(":more-label=\"t('layout.nav.more')\"");
      expect(layout).toContain(":close-label=\"t('layout.nav.close')\"");
    });

    // Logo ↔ side-menu icons and avatar ↔ page-header icons must line up by
    // construction: the bar's edge insets are computed from the same tokens
    // that place the icons, never hand-tuned numbers of their own.
    it("app bar edge insets are derived from the nav/card tokens the icons use", () => {
      const layout = readLayout();
      expect(layout).toMatch(
        /--app-shell-bar-start-inset:\s*calc\(\s*var\(--layout-nav-inset\)\s*\+\s*var\(--layout-nav-item-inset\)\s*\+\s*var\(--layout-icon-ink-inset\)/,
      );
      expect(layout).toMatch(
        /--app-shell-bar-end-inset:\s*calc\(\s*var\(--layout-card-inset\)\s*\+\s*var\(--layout-action-icon-inset\)/,
      );
      expect(layout).toMatch(/\.layout-main__inner\s*\{\s*padding:\s*var\(--layout-card-inset\)/);

      const navLinks = readFileSync(path.resolve(__dirname, "components/AppNavLinks.vue"), "utf-8");
      expect(navLinks).toContain("var(--layout-nav-inset");
      expect(navLinks).toContain("var(--layout-nav-item-inset");

      const shell = readShell();
      expect(shell).toContain("padding-inline-start: var(--app-shell-bar-start-inset");
      expect(shell).toContain("padding-inline-end: var(--app-shell-bar-end-inset");

      // The logo link itself adds no inline offset on top of the shell inset.
      const logo = readFileSync(path.resolve(__dirname, "components/AppLogo.vue"), "utf-8");
      expect(logo).toMatch(/\.layout-app__bar-logo-link\s*\{[\s\S]*?padding:\s*8px 0;/);
    });

    // Page-header title icon and back arrow start on the content edge (card inset).
    it("title icon and back arrow are placed from the card inset, the icon's glyph margin measured, not guessed", () => {
      const layout = readLayout();
      expect(layout).toMatch(
        /\.layout-page-header__back\s*\{[\s\S]*?margin-inline-start:\s*calc\(-1 \* \(var\(--layout-action-icon-inset\) \+ var\(--layout-back-arrow-ink-inset\)\)\)/,
      );
      expect(layout).toContain("useGlyphInset(pageHeaderVisible)");
      expect(layout.match(/marginInlineStart: `\$\{-\w+TitleGlyph\.inset\.value\}px`/g)).toHaveLength(1);
    });

    // NEO-108: on phones the logo and the avatar circle sit on the sheet's own
    // outer edges — one token for the sheet margin and both bar insets.
    it("phone bar edges are the content sheet's outer edges", () => {
      const layout = readLayout();
      expect(layout).toMatch(/--app-shell-bar-start-inset:\s*var\(--layout-sheet-margin\)/);
      expect(layout).toMatch(
        /--app-shell-bar-end-inset:\s*calc\(var\(--layout-sheet-margin\) - var\(--layout-user-btn-pad-end\)\)/,
      );
      expect(layout).toMatch(/\.layout-main__inner\s*\{\s*margin-inline:\s*var\(--layout-sheet-margin\)/);
    });

    // NEO-115: one content line on phones (sheet padding 16 + row inset 12),
    // a 48 px header row and three title steps (page 24 bold, back link 14 grey).
    it("phone content line, header height and title steps are on the 4 px grid", () => {
      const layout = readLayout();
      expect(layout).toMatch(/--layout-sheet-pad:\s*16px/);
      expect(layout).toMatch(/--layout-row-inset:\s*12px/);
      expect(layout).toMatch(/--layout-card-inset:\s*calc\(var\(--layout-sheet-pad\) \+ var\(--layout-row-inset\)\)/);
      expect(layout).toContain("'layout-page-header--child': !!parentRoute");
      expect(layout).toMatch(/\.layout-page-header__title \.layout-appbar__title \{\s*font-size: calc\(24px - 7px \* var\(--p(, 0)?\)\);\s*font-weight: 700;/);
      expect(layout).toMatch(/\.layout-page-header--child \.layout-appbar__title \{\s*font-size: 14px;/);
      const list = readFileSync(path.resolve(__dirname, "../components/AppEntityList.css"), "utf-8");
      // Rows bleed to the sheet's edges (e2e/entity-list-width.spec.ts checks the boxes).
      expect(list).toContain("padding-inline: calc(var(--layout-card-inset, 16px) - var(--layout-row-inset, 12px));");
      expect(list).toContain("margin-left: var(--layout-row-inset, 12px);");
    });

    // NEO-152: a list's name is the page heading (28 px bold), its record count
    // sits 4 px under it on desktop only, and an open icon search covers the
    // row while the title only fades (no layout jump).
    it("NEO-152 list header: 28 px title, desktop-only count line 4 px under it, search fades the title", () => {
      const layout = readLayout();
      expect(layout).toMatch(/\.layout-appbar__title \{\s*font-size: calc\(28px - 8px \* var\(--p(, 0)?\)\);\s*font-weight: 700;/);
      expect(layout).toMatch(/\.layout-page-header__titles \{\s*display: flex;\s*flex-direction: column;\s*gap: var\(--space-1, 4px\);/);
      expect(layout).toMatch(/v-if="!isMobile && !parentRoute && pageHeaderRow\.subtitle\.value !== null"/);
      expect(layout).toMatch(/\.layout-page-header__subtitle \{[^}]*max-height: calc\(18px/);
      expect(layout).toMatch(/\.layout-page-header--search \.layout-page-header__back \{\s*opacity: 0;\s*pointer-events: none;/);
      expect(layout).not.toMatch(/\.layout-page-header--search[^{]*\{\s*display: none;/);
      expect(layout).toMatch(/\.layout-main__inner > \.layout-page-header \{[^}]*position: sticky;/);
      // The title changes with the page (view transition), no animation of its own.
      expect(layout).not.toContain('<Transition name="title-fade"');
    });

    it("collapse chevron button is 32px with right-edge margin", () => {
      const rule = readLayout().match(/\.layout-collapse-btn\s*\{[\s\S]*?\}/)?.[0] ?? "";
      expect(rule).toMatch(/width:\s*32px/);
      expect(rule).toMatch(/height:\s*32px/);
      expect(rule).toMatch(/margin-inline-end:\s*8px/);
    });

    it("account button has no custom hover/focus size animation (two prior attempts both looked broken live)", () => {
      // CORE-131: the button's look moved to AppAccountButton. Only its focus
      // tint (background-color) fades; the button itself never scales or resizes.
      const source = readFileSync(path.resolve(__dirname, "components/AppAccountButton.vue"), "utf-8");
      const buttonRules = [...source.matchAll(/\.layout-user-btn(?::focus-visible)?\s*\{[\s\S]*?\}/g)].map((m) => m[0]);
      expect(buttonRules.length).toBeGreaterThan(0);
      for (const rule of buttonRules) {
        expect(rule).not.toMatch(/(^|[\s;{])transform:/);
        expect(rule).not.toMatch(/transition:[^;]*(width|height|transform|padding)/);
      }
      expect(source).not.toMatch(/\.layout-user-btn:hover/);
    });
  });

  describe("view transitions", () => {
    it("RouterView uses Transition with view-fade-lift for smooth view changes", () => {
      const appLayoutSource = readFileSync(path.resolve(__dirname, "AppLayout.vue"), "utf-8");
      expect(appLayoutSource).toContain("RouterView");
      expect(appLayoutSource).toContain("Transition");
      expect(appLayoutSource).toContain('name="view-fade-lift"');
      expect(appLayoutSource).toContain('mode="out-in"');
    });
  });
});
