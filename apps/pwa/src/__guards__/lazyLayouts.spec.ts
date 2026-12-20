import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const routes = readFileSync(path.resolve(here, "../router/routes.ts"), "utf-8");

describe("lazy layouts (CORE-656)", () => {
  it("@CORE-656 AC4 keeps the signed-in and patient shells out of the login bundle", () => {
    expect(routes).not.toMatch(/^import (AppLayout|PatientLayout) from/m);
    expect(routes).toMatch(/AppLayout = defineAsyncComponent\(\(\) => import\("\.\.\/layouts\/AppLayout\.vue"\)\)/);
    expect(routes).toMatch(/PatientLayout = defineAsyncComponent\(\(\) => import\("\.\.\/layouts\/PatientLayout\.vue"\)\)/);
    expect(routes).toMatch(/^import PublicLayout from/m);
  });
});
