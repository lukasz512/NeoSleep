import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const routes = readFileSync(path.resolve(here, "../router/routes.ts"), "utf-8");

describe("lazy layouts (CORE-656)", () => {
  it("@CORE-656 AC4 keeps the signed-in and patient shells out of the login bundle", () => {
    expect(routes).not.toMatch(/^import (AppLayout|PatientLayout) from/m);
    expect(routes).toMatch(/loadAppLayout = \(\) => import\("\.\.\/layouts\/AppLayout\.vue"\)/);
    expect(routes).toMatch(/loadPatientLayout = \(\) => import\("\.\.\/layouts\/PatientLayout\.vue"\)/);
    expect(routes).toMatch(/AppLayout = defineAsyncComponent\(loadAppLayout\)/);
    expect(routes).toMatch(/PatientLayout = defineAsyncComponent\(loadPatientLayout\)/);
    // the router waits for the shell, so the URL never changes ahead of a mounted page
    expect(readFileSync(path.resolve(here, "../router/index.ts"), "utf-8")).toMatch(/beforeResolve\(\(to\) => loadLayoutFor\(to\.meta\.layout\)/);
    expect(routes).toMatch(/^import PublicLayout from/m);
  });
});
