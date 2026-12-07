import type { AuthTokenPayload, PatientTokenPayload } from "../utils/jwt.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth/requireRole after verifying the Authorization: Bearer token. */
      user?: AuthTokenPayload;
      /** Set by requirePatientAuth after verifying an aud="patient" token (ADR-030). */
      patient?: PatientTokenPayload;
    }
  }
}

export {};
