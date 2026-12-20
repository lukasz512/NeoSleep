import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const htaccess = readFileSync(path.resolve(here, "../../public/.htaccess"), "utf-8");

/** The `<If>` block CORE-655 adds: its URI regex and the header it sets. */
const block = /<If "%\{REQUEST_URI\} =~ m#(.+?)#">\s*Header set Cache-Control "([^"]+)"/.exec(htaccess);
const immutableUri = new RegExp(block?.[1] ?? "(?!)");
const immutableHeader = block?.[2];
const noCacheFiles = new RegExp(/<FilesMatch "([^"]+)">/.exec(htaccess)?.[1] ?? "(?!)");

describe("asset cache headers (.htaccess)", () => {
  it("@CORE-655 AC1 serves hashed /assets/ files for a year, immutable", () => {
    expect(immutableHeader).toBe("public, max-age=31536000, immutable");
    for (const name of ["index-BqXqfIYR.js", "vendor-vue-_a1B2c3D.js", "index-Dx3-aZ9q.css", "materialdesignicons-webfont-B7mPAyJt.woff2", "logo-CkLm0pQr.png"]) {
      expect(immutableUri.test(`/assets/${name}`), name).toBe(true);
    }
  });

  it("@CORE-655 AC2 keeps the entry files on no-cache", () => {
    for (const name of ["index.html", "sw.js", "registerSW.js", "manifest.webmanifest", "version.json"]) {
      expect(noCacheFiles.test(name), name).toBe(true);
      expect(immutableUri.test(`/${name}`), name).toBe(false);
      expect(immutableUri.test(`/assets/${name}`), `/assets/${name}`).toBe(false);
    }
  });

  it("@CORE-655 AC3 never marks files outside /assets/ or unhashed ones immutable", () => {
    expect(immutableUri.test("/index-BqXqfIYR.js")).toBe(false);
    expect(immutableUri.test("/files/guide-ABCDEFGH.pdf")).toBe(false);
    expect(immutableUri.test("/assets/logo.png")).toBe(false);
    expect(immutableUri.test("/assets/")).toBe(false);
  });

  it("@CORE-655 AC4 matches every kind of file a real build puts in /assets/", () => {
    // Names copied from a real build (one per extension); plus the whole dist when it has been built.
    const real = [
      "frontal-opening-D3e2wSMm.jpeg",
      "materialdesignicons-webfont-CSr8KVlo.eot",
      "materialdesignicons-webfont-Dp5v-WZN.woff2",
      "pdf.worker.min-yatZIOMy.mjs",
    ];
    const dist = path.resolve(here, "../../dist/assets");
    const built = existsSync(dist) ? readdirSync(dist) : [];
    const missed = [...real, ...built].filter((f) => !immutableUri.test(`/assets/${f}`));
    expect(missed).toEqual([]);
  });
});
