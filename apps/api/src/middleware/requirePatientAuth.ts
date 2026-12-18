import type { Request, Response, NextFunction } from "express";
import { AuthError, ForbiddenError } from "../errors.js";
import { getBearerToken, verifyAuthToken, verifyPatientToken } from "../utils/jwt.js";

/** ADR-030 rule 1. Only aud="patient" tokens pass. Missing/invalid token → 401;
 *  a validly signed staff token → 403 (authenticated, wrong principal type).
 *  Signature+expiry only, like requireAuth; the token_version check lives in
 *  buildPatientContext() where a tenant client is open. */
export function requirePatientAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    next(new AuthError("Authentication required"));
    return;
  }
  try {
    req.patient = verifyPatientToken(token);
  } catch {
    try {
      verifyAuthToken(token);
      next(new ForbiddenError("Insufficient permissions"));
    } catch {
      next(new AuthError("Authentication required"));
    }
    return;
  }
  next();
}
