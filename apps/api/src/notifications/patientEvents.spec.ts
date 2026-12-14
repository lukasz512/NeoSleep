import { describe, it, expect } from "vitest";
import bcrypt from "bcrypt";
import type { PoolClient } from "pg";
import { withTenant, insertStaffUser, insertPractitioner, getGlobalTerritoryId } from "../db.js";
import type { TenantContext } from "../context/TenantContext.js";
import { CreatePatientCommand, UpdatePatientCommand } from "../commands/patient.js";
import { CreateSleepStudyCommand, UpdateSleepStudyCommand } from "../commands/sleepStudy.js";
import { CreateTreatmentPlanCommand } from "../commands/treatmentPlan.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
const uniq = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function ctxFor(client: PoolClient): Promise<TenantContext> {
  const email = `qa-pev-${uniq()}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await insertStaffUser(client, email, "QA", "Pilot", "admin", hash, false);
  return {
    slug: TENANT_SLUG,
    client,
    user: { id: user!.id, email, role: "admin", roles: [{ role: "admin", territory_id: await getGlobalTerritoryId(client) }] },
    requestId: `test-${uniq()}`,
  };
}

async function doctor(client: PoolClient): Promise<{ id: string; identity_id: string }> {
  const p = await insertPractitioner(client, { first_name: "Doc", last_name: `Ev-${uniq()}`, email: `qa-pev-doc-${uniq()}@neosleepcare.com` });
  return { id: p.id, identity_id: p.identity_id };
}

async function typesFor(client: PoolClient, identityId: string): Promise<string[]> {
  const { rows } = await client.query<{ type: string }>(`SELECT type FROM notification WHERE identity_id = $1 ORDER BY type`, [identityId]);
  return rows.map((r) => r.type);
}

describe("patient events reach the treating doctor only (NEO-326)", () => {
  it("@NEO-326 AC3 new study, result ready and plan change notify the assigned doctor, not another doctor", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const ctx = await ctxFor(client);
      const mine = await doctor(client);
      const other = await doctor(client);
      const patient = await CreatePatientCommand(ctx, { gender: "male", date_of_birth: "1980-01-01", first_name: "Ev", last_name: `P-${uniq()}`, email: `qa-pev-p-${uniq()}@example.com`, phone: "600100200", practitioner_id: mine.id });
      const study = await CreateSleepStudyCommand(ctx, { patient_id: patient.id, status: "ordered" });
      await UpdateSleepStudyCommand(ctx, study.id, { status: "results_received" });
      await CreateTreatmentPlanCommand(ctx, { patient_id: patient.id, sleep_study_id: study.id, type: "dental_appliance" } as never);

      expect(await typesFor(client, mine.identity_id)).toEqual(
        expect.arrayContaining(["patient_assigned", "sleep_study_added", "sleep_study_result_ready", "treatment_plan_changed"]),
      );
      expect(await typesFor(client, other.identity_id)).toEqual([]);
    });
  });

  it("@NEO-326 AC3 re-assigning a patient notifies the new doctor", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const ctx = await ctxFor(client);
      const first = await doctor(client);
      const second = await doctor(client);
      const patient = await CreatePatientCommand(ctx, { gender: "male", date_of_birth: "1980-01-01", first_name: "Ev", last_name: `P-${uniq()}`, email: `qa-pev-p-${uniq()}@example.com`, phone: "600100200", practitioner_id: first.id });
      await UpdatePatientCommand(ctx, patient.id, { practitioner_id: second.id } as never);
      expect(await typesFor(client, second.identity_id)).toEqual(["patient_assigned"]);
    });
  });
});
