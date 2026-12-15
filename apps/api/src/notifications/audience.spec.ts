import { describe, it, expect } from "vitest";
import bcrypt from "bcrypt";
import type { PoolClient } from "pg";
import { withTenant, insertStaffUser } from "../db.js";
import { insertNotification, getNotificationsPaginated, getUnreadNotificationCount } from "../db/notification.js";
import { NOTIFICATION_TYPES } from "./catalog.js";
import { TYPE_ROLES, hiddenTypesForRoles, getRolesForIdentity, resolveStaffAudience, resolvePatientAudience } from "./audience.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";

const uniq = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function staff(client: PoolClient, role: string, region: string | null): Promise<{ id: string; identity_id: string }> {
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await insertStaffUser(client, `qa-aud-${uniq()}@neosleepcare.com`, "QA", role, role as never, hash, false);
  if (!user) throw new Error("user not created");
  await client.query("UPDATE identities SET region = $2 WHERE id = $1", [user.identity_id, region]);
  return user;
}

describe("notification audience policy (NEO-326)", () => {
  it("@NEO-326 AC1 every catalog type has an audience rule", () => {
    for (const t of NOTIFICATION_TYPES) expect(TYPE_ROLES[t].length, t).toBeGreaterThan(0);
  });

  it("@NEO-326 AC1 a doctor-only reader never sees a colleague-joined row; admin and manager do", () => {
    expect(hiddenTypesForRoles(["doctor"])).toContain("practitioner_invite_accepted");
    expect(hiddenTypesForRoles(["doctor"])).toContain("problem_report_new");
    expect(hiddenTypesForRoles(["manager"])).not.toContain("practitioner_invite_accepted");
    expect(hiddenTypesForRoles(["manager"])).toContain("problem_report_new");
    expect(hiddenTypesForRoles(["admin"])).toEqual([]);
    expect(hiddenTypesForRoles(["doctor", "admin"])).toEqual([]);
  });

  it("@NEO-326 AC1 the inbox hides rows the reader's role may not see, including old ones", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const doctorUser = await staff(client, "doctor", "MX");
      await insertNotification(client, { identity_id: doctorUser.identity_id, type: "practitioner_invite_accepted", title: "Doctor joined" });
      await insertNotification(client, { identity_id: doctorUser.identity_id, type: "appointment_booked", title: "Booked" });
      const roles = await getRolesForIdentity(client, doctorUser.identity_id);
      expect(roles).toEqual(["doctor"]);
      const hidden = hiddenTypesForRoles(roles);
      const { rows, total } = await getNotificationsPaginated(client, doctorUser.identity_id, "all", 1, 20, hidden);
      expect(rows.map((r) => r.type)).toEqual(["appointment_booked"]);
      expect(total).toBe(1);
      expect(await getUnreadNotificationCount(client, doctorUser.identity_id, hidden)).toBe(1);
    });
  });

  it("@NEO-326 AC2 admins get all, managers only their region, other roles and doctors none unless named", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const region = `T${uniq().slice(-6)}`;
      const admin = await staff(client, "admin", null);
      const managerHere = await staff(client, "manager", region);
      const managerElsewhere = await staff(client, "manager", `${region}-X`);
      const doctor = await staff(client, "doctor", region);
      const inviterRep = await staff(client, "rep", region);

      const got = await resolveStaffAudience(client, { region, extraStaffIdentityIds: [inviterRep.identity_id, doctor.identity_id] });
      expect(got).toContain(admin.identity_id);
      expect(got).toContain(managerHere.identity_id);
      expect(got).toContain(inviterRep.identity_id);
      expect(got).not.toContain(managerElsewhere.identity_id);
      expect(got).not.toContain(doctor.identity_id);
    });
  });

  it("@NEO-326 AC2 a patient event reaches the assigned doctor but never another doctor", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const one = async <T>(sql: string, params: unknown[]): Promise<T> => (await client.query(sql, params)).rows[0] as T;
      const region = `T${uniq().slice(-6)}`;
      const mine = await one<{ id: string }>(`INSERT INTO identities (first_name, last_name, region) VALUES ('Ana', 'Mine', $1) RETURNING id`, [region]);
      const myDoc = await one<{ id: string }>(`INSERT INTO practitioner (identity_id) VALUES ($1) RETURNING id`, [mine.id]);
      const other = await one<{ id: string }>(`INSERT INTO identities (first_name, last_name, region) VALUES ('Bob', 'Other', $1) RETURNING id`, [region]);
      await one(`INSERT INTO practitioner (identity_id) VALUES ($1) RETURNING id`, [other.id]);
      const pat = await one<{ id: string }>(`INSERT INTO identities (first_name, last_name, region) VALUES ('Pat', 'Ient', $1) RETURNING id`, [region]);
      const patient = await one<{ id: string }>(`INSERT INTO patient (identity_id, practitioner_id) VALUES ($1, $2) RETURNING id`, [pat.id, myDoc.id]);
      const manager = await staff(client, "manager", region);

      const got = await resolvePatientAudience(client, patient.id);
      expect(got).toContain(mine.id);
      expect(got).toContain(manager.identity_id);
      expect(got).not.toContain(other.id);
    });
  });
});
