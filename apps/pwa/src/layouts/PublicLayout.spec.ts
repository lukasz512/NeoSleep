import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("PublicLayout", () => {
  const layoutPath = path.resolve(__dirname, "PublicLayout.vue");
  const source = readFileSync(layoutPath, "utf-8");

  describe("template structure", () => {
    it("uses wrapper with layout-public class", () => {
      expect(source).toContain("layout-public");
      expect(source).toMatch(/class="[^"]*layout-public[^"]*"/);
    });

    it("renders router outlet for child routes", () => {
      expect(source).toMatch(/<router-view[\s>]|<RouterView[\s>]/);
    });

    it("uses Transition with view-fade-lift for smooth route changes (same as AppLayout)", () => {
      expect(source).toContain("Transition");
      expect(source).toContain('name="view-fade-lift"');
    });

    it("has no sidebar or app chrome (minimal wrapper)", () => {
      expect(source).not.toContain("layout-app");
      expect(source).not.toContain("AppSidebar");
    });
  });

  describe("styles", () => {
    it("layout-public is a fixed, non-scrolling full viewport with padding", () => {
      expect(source).toMatch(/\.layout-public\s*\{[\s\S]*?height:\s*100dvh/);
      expect(source).toMatch(/\.layout-public\s*\{[\s\S]*?overflow:\s*hidden/);
      // Safe-area-aware (see index.html's viewport-fit=cover) but still
      // falls back to a plain 16px on devices/browsers without a notch/inset.
      // Exposed as --layout-public-inset-* so a self-scrolling view can extend under it.
      expect(source).toMatch(/--layout-public-inset-top:\s*max\(16px, env\(safe-area-inset-top\)\)/);
      expect(source).toMatch(/\.layout-public\s*\{[\s\S]*?padding:\s*var\(--layout-public-inset-top\)/);
    });

    it("styles are scoped", () => {
      expect(source).toMatch(/<style[^>]*\sscoped/);
    });
  });

  describe("script", () => {
    it("uses script setup and has no required props", () => {
      expect(source).toContain("<script setup");
      expect(source).not.toMatch(/defineProps\s*<\s*\{[^}]*\w+[^}]*\}>/);
    });
  });
});

describe("PublicLayout overscroll ground", () => {
  const source = readFileSync(path.resolve(__dirname, "PublicLayout.vue"), "utf-8");
  it("@CORE-732 AC1 paints html/body with the layout color and restores them", () => {
    expect(source).toContain("paintRoot");
    expect(source).toContain('overscrollBehavior = "none"');
    expect(source).toContain("onBeforeUnmount(restoreRoot)");
  });
});
