import { describe, it, expect } from "vitest";
import { homePathForRole, isRoleAllowed, navRoutesForRole, navParentName, phoneBarOrder, routes, DOCTOR_FALLBACK_HOME } from "./routes";

// CORE-359: the phone bottom bar shows the first 4 entries; order is route config (phoneBarRank meta).
describe("phoneBarOrder", () => {
  it("@CORE-359 AC1 rep and admin phone bar (first 4) includes Patients, Clinics goes under More", () => {
    for (const role of ["rep", "admin"] as const) {
      const bar = phoneBarOrder(navRoutesForRole(role))
        .slice(0, 4)
        .map((r) => r.name);
      expect(bar).toContain("patients");
      // Admin has 5 entries, so Clinics is pushed under More; rep has only 4, all on the bar.
      if (role === "admin") expect(bar).not.toContain("hco");
    }
  });

  it("@CORE-359 AC2 bar order follows phoneBarRank, unranked keep nav order, sidebar order unchanged", () => {
    const items = [{ n: "a" }, { n: "b", phoneBarRank: 2 }, { n: "c", phoneBarRank: 1 }, { n: "d" }];
    expect(phoneBarOrder(items).map((i) => i.n)).toEqual(["c", "b", "a", "d"]);
    const names = navRoutesForRole("admin").map((r) => r.name);
    expect(names.indexOf("hco")).toBeLessThan(names.indexOf("patients"));
  });
});

// NEO-55: AppLayout's back arrow and "← <Module>" title come from this mapping.
describe("navParentName", () => {
  it("maps every detail route (`:id` or deeper) to an existing list route", () => {
    const named = routes.filter((r): r is typeof r & { name: string } => typeof r.name === "string");
    const detailNames = named.filter((r) => r.path.includes("/:") && r.meta?.layout === "app").map((r) => r.name);
    expect(detailNames.length).toBeGreaterThan(0);
    for (const name of detailNames) {
      const parent = navParentName(name);
      expect(parent, `no parent for ${name}`).toBeDefined();
      expect(named.some((r) => r.name === parent)).toBe(true);
    }
  });

  it("is undefined for top-level modules", () => {
    expect(navParentName("patients")).toBeUndefined();
    expect(navParentName("dashboard")).toBeUndefined();
  });
});

describe("isRoleAllowed", () => {
  it("allows any role when a route has no roles restriction", () => {
    expect(isRoleAllowed(undefined, "rep")).toBe(true);
    expect(isRoleAllowed(undefined, null)).toBe(true);
  });

  it("denies when the role isn't in the allowed list", () => {
    expect(isRoleAllowed(["admin", "manager"], "rep")).toBe(false);
  });

  it("denies when there is no role at all", () => {
    expect(isRoleAllowed(["admin"], undefined)).toBe(false);
    expect(isRoleAllowed(["admin"], null)).toBe(false);
  });

  it("allows when the role is in the allowed list", () => {
    expect(isRoleAllowed(["admin", "manager"], "manager")).toBe(true);
  });

  it("admin always bypasses the roles list, even when not explicitly listed", () => {
    expect(isRoleAllowed(["rep"], "admin")).toBe(true);
  });
});

describe("navRoutesForRole", () => {
  it("rep does not see /users", () => {
    expect(navRoutesForRole("rep").some((r) => r.path === "/users")).toBe(false);
  });

  it("admin sees everything, including /users and /leads (always bypasses role restrictions)", () => {
    const paths = navRoutesForRole("admin").map((r) => r.path);
    expect(paths).toContain("/users");
    expect(paths).toContain("/leads");
  });

  it("unauthenticated (no role) sees nothing restricted", () => {
    expect(navRoutesForRole(null)).toEqual([]);
  });

  it("rep/kam/msl/doctor do not see /documents — admin/manager only, same as /users", () => {
    for (const role of ["rep", "kam", "msl", "doctor"] as const) {
      expect(navRoutesForRole(role).some((r) => r.path === "/documents")).toBe(false);
    }
  });

  it("only admin sees /issues — rep/kam/msl/doctor/manager do not", () => {
    for (const role of ["rep", "kam", "msl", "doctor", "manager"] as const) {
      expect(navRoutesForRole(role).some((r) => r.path === "/issues")).toBe(false);
    }
    expect(navRoutesForRole("admin").some((r) => r.path === "/issues")).toBe(true);
  });

  it("manager and admin see /documents", () => {
    expect(navRoutesForRole("manager").some((r) => r.path === "/documents")).toBe(true);
    expect(navRoutesForRole("admin").some((r) => r.path === "/documents")).toBe(true);
  });
});

describe("homePathForRole", () => {
  it("sends admin to the dashboard; a manager never sees it", () => {
    expect(homePathForRole("admin")).toBe("/dashboard");
    expect(navRoutesForRole("manager").some((r) => r.path === "/dashboard")).toBe(false);
  });

  it("lands a doctor on their Panel (NEO-233; the guard falls back to patients while its switch is off)", () => {
    expect(homePathForRole("doctor")).toBe("/dashboard");
    expect(navRoutesForRole("doctor")[0]?.path).toBe("/dashboard");
    expect(DOCTOR_FALLBACK_HOME).toBe("/patients");
  });

  it("lands a manager on patients", () => {
    expect(homePathForRole("manager")).toBe("/patients");
  });

  it("@CORE-644 AC1 lands the field-force roles on the calendar", () => {
    expect(homePathForRole("rep")).toBe("/calendar");
    expect(homePathForRole("kam")).toBe("/calendar");
    expect(homePathForRole("msl")).toBe("/calendar");
  });
});
