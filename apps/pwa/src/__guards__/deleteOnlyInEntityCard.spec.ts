import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { entityActionMenuIconClass } from "../config/entityActions";

/**
 * CORE-387: Delete lives only in the opened entity card, and it is one shared
 * confirmation. Territories has no detail view, so its list menu keeps Delete.
 */
const views = join(__dirname, "..", "views");
const read = (name: string) => readFileSync(join(views, name), "utf-8");

const LIST_VIEWS = ["UsersView.vue", "HCOView.vue", "HCPView.vue", "LeadsView.vue", "PatientsView.vue"];
const DETAIL_VIEWS = [
  "HCODetailView.vue",
  "HCPDetailView.vue",
  "PatientDetailView.vue",
  "LeadDetailView.vue",
  "UserDetailView.vue",
];

describe("delete only inside the entity card", () => {
  it.each(LIST_VIEWS)("@CORE-387 AC1 %s has no Delete in its list menu", (file) => {
    const src = read(file);
    expect(src).not.toMatch(/entityActionIcon\(\s*['"]delete['"]\s*\)/);
    expect(src).not.toMatch(/entityActionMenuIconClass\(\s*['"]delete['"]\s*\)/);
  });

  it("@CORE-387 AC1 Territories is the only list menu that keeps Delete", () => {
    expect(read("TerritoriesView.vue")).toMatch(/entityActionIcon\(\s*['"]delete['"]\s*\)/);
  });

  it.each(DETAIL_VIEWS)("@CORE-387 AC2 %s deletes through the shared dialog and composable", (file) => {
    const src = read(file);
    expect(src).toContain("useEntityDelete(");
    expect(src).toContain("<EntityDeleteDialog");
    expect(src).not.toMatch(/<AppConfirmDialog[^>]*v-model="showDeleteConfirm"/);
  });

  it("@CORE-387 AC3 menu icons are monochrome; only delete is red", () => {
    expect(entityActionMenuIconClass("edit")).toBe("pwa-action-icon");
    expect(entityActionMenuIconClass("scheduleVisit")).toBe("pwa-action-icon");
    expect(entityActionMenuIconClass("delete")).toContain("pwa-action-icon--error");
  });
});
