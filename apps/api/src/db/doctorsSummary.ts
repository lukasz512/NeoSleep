import type { PoolClient } from "pg";
import { DatabaseError } from "../errors.js";

/** CORE-670: how many days count as "new" and as "recently active" on the owner Panel. */
export const DOCTORS_SUMMARY_DAYS = 30;

export interface DoctorsSummary {
  total: number;
  /** Added within the last 30 days. */
  new: number;
  /** Referred a patient within the last 30 days. */
  active: number;
  /** Everyone else: total - active. */
  inactive: number;
}

export async function getDoctorsSummary(client: PoolClient): Promise<DoctorsSummary> {
  try {
    const { rows } = await client.query<{ total: string; new: string; active: string }>(
      `SELECT count(*) AS total,
              count(*) FILTER (WHERE pr.created_at >= now() - make_interval(days => $1)) AS new,
              count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM patient pa
                 WHERE pa.practitioner_id = pr.id AND pa.deleted_at IS NULL
                   AND pa.created_at >= now() - make_interval(days => $1))) AS active
         FROM practitioner pr
        WHERE pr.deleted_at IS NULL`,
      [DOCTORS_SUMMARY_DAYS]
    );
    const total = Number(rows[0].total);
    const active = Number(rows[0].active);
    return { total, new: Number(rows[0].new), active, inactive: total - active };
  } catch (err) {
    throw new DatabaseError("getDoctorsSummary", err);
  }
}
