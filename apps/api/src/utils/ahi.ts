import { ValidationError } from "../errors.js";

/** Apnea-hypopnea events per hour (CORE-572): anything outside this is a typo or bad data, never a result. */
export const AHI_MIN = 0;
export const AHI_MAX = 200;

/** SQL condition for a stored AHI worth showing; older rows may hold anything. */
export const PLAUSIBLE_AHI_SQL = `ahi_score BETWEEN ${AHI_MIN} AND ${AHI_MAX}`;

/** A stored value as it may be shown: null when it cannot be a result. */
export function plausibleAhiOrNull(value: number | null): number | null {
  return value !== null && value >= AHI_MIN && value <= AHI_MAX ? value : null;
}

export function assertPlausibleAhi(value: number | undefined, field: string): void {
  if (value !== undefined && !(value >= AHI_MIN && value <= AHI_MAX)) {
    throw new ValidationError(`${field} must be between ${AHI_MIN} and ${AHI_MAX}`, field);
  }
}
