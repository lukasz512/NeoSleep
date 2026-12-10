import { describe, it, expect } from "vitest";
import { resolveNotificationResolution } from "./catalog.js";

describe("resolveNotificationResolution", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const future = new Date("2026-12-11T10:00:00Z");
  const past = new Date("2026-12-09T10:00:00Z");
  const r = (type: string, status: string, patientResponse: string | null, startAt: Date) =>
    resolveNotificationResolution(type, { status, patientResponse, startAt }, now);

  it("@CORE-437 AC1 keeps a still-open visit open", () => {
    expect(r("appointment_patient_unconfirmed", "scheduled", null, future)).toBeNull();
    expect(r("appointment_patient_cannot_attend", "scheduled", "cannot_attend", future)).toBeNull();
  });

  it("@CORE-437 AC2 closes the row when the visit is confirmed, moved, cancelled or past", () => {
    expect(r("appointment_patient_unconfirmed", "scheduled", "confirmed", future)).toBe("confirmed");
    expect(r("appointment_patient_cannot_attend", "scheduled", null, future)).toBe("rescheduled");
    expect(r("appointment_patient_unconfirmed", "cancelled", null, future)).toBe("cancelled");
    expect(r("appointment_patient_unconfirmed", "scheduled", null, past)).toBe("past");
    expect(r("appointment_patient_unconfirmed", "completed", null, future)).toBe("past");
  });

  it("@CORE-437 AC2 never resolves one-tap types", () => {
    expect(r("appointment_booked", "cancelled", null, past)).toBeNull();
  });
});
