// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(APP, "dist-godaddy-neocrm");
const WORKFLOW = resolve(APP, "../../../.github/workflows/deploy-neocrm-alfredjan.yml");

beforeAll(() => {
  execFileSync("bash", [join(APP, "scripts/package-neocrm.sh")], { cwd: APP, stdio: "pipe" });
}, 120_000);

describe("neoCRM package for alfredjan.com/neoCRM", () => {
  it("@CORE-537 AC1 loads every script and style from /neoCRM/", () => {
    const html = readFileSync(join(OUT, "page/neoCRM/index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThanOrEqual(2);
    for (const ref of refs) expect(ref.startsWith("/neoCRM/")).toBe(true);
    expect(readFileSync(join(OUT, "page/neoCRM/.htaccess"), "utf8")).toContain("RewriteBase /neoCRM/");
  });

  it("@CORE-537 AC2 holds only the neoCRM page", () => {
    const files = readdirSync(join(OUT, "page/neoCRM/assets"));
    expect(files.some((f) => f.startsWith("neocrm-"))).toBe(true);
    expect(files.some((f) => f.startsWith("main-"))).toBe(false);
    expect(existsSync(join(OUT, "page/neoCRM/media"))).toBe(false);
    const all = [join(OUT, "page/neoCRM/index.html"), join(OUT, "page/neoCRM/.htaccess")];
    for (const f of all) expect(readFileSync(f, "utf8")).not.toContain("/corporativo/");
  });

  it("@CORE-537 AC3 redirects lower-case /neocrm to /neoCRM/ with the query kept", () => {
    const ht = readFileSync(join(OUT, "alias/neocrm/.htaccess"), "utf8");
    expect(ht).toMatch(/RewriteRule \^ \/neoCRM\/ \[L,R=301,QSA\]/);
  });

  it("@CORE-537 AC4 deploys with its own alfredjan.com FTP account", () => {
    const wf = readFileSync(WORKFLOW, "utf8");
    expect(wf).toContain("secrets.ALFREDJAN_FTP_USERNAME");
    expect(wf).toContain("secrets.ALFREDJAN_FTP_DIR");
    expect(wf).not.toMatch(/secrets\.FTP_(SERVER|USERNAME|PASSWORD)/);
    expect(wf).toContain("dangerous-clean-slate: false");
  });
});
