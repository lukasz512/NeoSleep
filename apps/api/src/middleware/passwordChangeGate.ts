import type { Request, Response, NextFunction } from "express";
import { getBearerToken, verifyAuthToken } from "../utils/jwt.js";

/** What a user who still has to change their password may reach: signing in and out,
 *  changing it, and what the change-password screen itself loads. Relative to /api/v1. */
const ALLOWED = [/^\/auth\//, /^\/config\/(app|i18n)$/];

/** Mounted on /api/v1 ahead of every router (CORE-574): the rule is enforced by the
 *  API, not by the app's redirect. A missing or invalid token passes through to the
 *  route's own guard. */
export function passwordChangeGate(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token || ALLOWED.some((path) => path.test(req.path))) {
    next();
    return;
  }
  let pending: boolean;
  try {
    pending = verifyAuthToken(token).forcePasswordChange === true;
  } catch {
    next();
    return;
  }
  if (pending) {
    res.status(403).json({ error: "Change your password to continue.", code: "FORBIDDEN", reason: "PASSWORD_CHANGE_REQUIRED" });
    return;
  }
  next();
}
