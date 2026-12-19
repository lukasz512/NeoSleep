import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { insertAuditLog } from "../db.js";
import { AppError } from "../errors.js";
import {
  bumpLoginCodeAttempts,
  findSoleLoginPatientIdByEmail,
  insertPatientRefreshToken,
  lockLiveLoginCodeByEmail,
  lockPatientRefreshToken,
  markLoginCodeUsed,
  replaceLoginCode,
  revokeAllPatientRefreshTokens,
  revokePatientRefreshToken,
} from "../db/patientSession.js";
import { getPatientTokenVersion } from "../db/patientAuth.js";
import { getPatientPdfContext } from "../db/patientPdfContext.js";
import { sendPatientLoginCodeEmail } from "../mailer.js";
import { generateToken } from "../utils/generateToken.js";
import { hashToken } from "../utils/hashToken.js";
import { signPatientToken } from "../utils/jwt.js";
import { resolveSendLanguage } from "../utils/patientEmailLocale.js";

/**
 * NEO-335 — patient sign-in by emailed one-time code, plus the rotating session (ADR-031).
 * Every failure on the public side is the same error, so a caller learns nothing about which emails or codes exist.
 */

export const PATIENT_CODE_TTL_MINUTES = 10;
export const PATIENT_CODE_MAX_ATTEMPTS = 5;
export const PATIENT_REFRESH_TTL_DAYS = 30;

export class PatientLoginInvalidError extends AppError {
  constructor() {
    super("This code is not valid", "CODE_INVALID", 401);
  }
}

export class PatientRefreshInvalidError extends AppError {
  constructor() {
    super("This session has ended", "SESSION_ENDED", 401);
  }
}

export interface PatientSession {
  token: string;
  refresh_token: string;
}

function sixDigits(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
}

/** Always resolves the same way. Only a known single patient gets a mail. */
export async function RequestPatientCodeCommand(client: PoolClient, tenantSlug: string, rawEmail: unknown, body: { language?: unknown } = {}): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email.includes("@")) return;
  const patientId = await findSoleLoginPatientIdByEmail(client, email);
  if (!patientId) return;
  const context = await getPatientPdfContext(client, patientId);
  if (!context) return;
  const code = sixDigits();
  await replaceLoginCode(client, patientId, hashToken(code), new Date(Date.now() + PATIENT_CODE_TTL_MINUTES * 60_000));
  const language = resolveSendLanguage(body.language, context.patient_language, context.patient_region);
  await sendPatientLoginCodeEmail(
    email,
    code,
    { title: context.patient_salutation, firstName: context.patient_first_name, lastName: context.patient_last_name, language: language.language, region: language.region },
    { name: context.organization_name, email: context.organization_email },
    { tenant: tenantSlug, kind: "patient_login_code" },
    PATIENT_CODE_TTL_MINUTES
  );
}

/** Mints the access token and a fresh refresh token for a patient. */
export async function issuePatientSession(client: PoolClient, tenantSlug: string, patientId: string): Promise<PatientSession> {
  const version = await getPatientTokenVersion(client, patientId);
  if (version === null) throw new PatientRefreshInvalidError();
  const refresh = generateToken();
  await insertPatientRefreshToken(client, patientId, hashToken(refresh), new Date(Date.now() + PATIENT_REFRESH_TTL_DAYS * 86_400_000));
  return { token: signPatientToken({ id: patientId, tenant: tenantSlug, token_version: version }), refresh_token: refresh };
}

export async function VerifyPatientCodeCommand(client: PoolClient, tenantSlug: string, rawEmail: unknown, rawCode: unknown): Promise<PatientSession> {
  const email = normalizeEmail(rawEmail);
  const code = typeof rawCode === "string" ? rawCode.trim() : "";
  if (!email.includes("@") || !/^\d{6}$/.test(code)) throw new PatientLoginInvalidError();
  const row = await lockLiveLoginCodeByEmail(client, email);
  if (!row) throw new PatientLoginInvalidError();
  if (!safeEqual(row.code_hash, hashToken(code))) {
    await bumpLoginCodeAttempts(client, row.id, row.attempts + 1 >= PATIENT_CODE_MAX_ATTEMPTS);
    throw new PatientLoginInvalidError();
  }
  await markLoginCodeUsed(client, row.id);
  const session = await issuePatientSession(client, tenantSlug, row.patient_id);
  await insertAuditLog(client, {
    user_id: null,
    action: "login",
    entity_type: "Patient",
    entity_id: row.patient_id,
    entity_after: { method: "email_code" },
    request_id: null,
    metadata: { actor: "patient" },
  });
  return session;
}

/** Rotates the refresh token. A token that was already rotated or revoked ends every session of that patient. */
export async function RefreshPatientSessionCommand(client: PoolClient, tenantSlug: string, refreshToken: unknown): Promise<PatientSession> {
  if (typeof refreshToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(refreshToken)) throw new PatientRefreshInvalidError();
  const row = await lockPatientRefreshToken(client, hashToken(refreshToken));
  if (!row) throw new PatientRefreshInvalidError();
  if (row.revoked) {
    await revokeAllPatientRefreshTokens(client, row.patient_id);
    throw new PatientRefreshInvalidError();
  }
  if (row.expired) throw new PatientRefreshInvalidError();
  await revokePatientRefreshToken(client, row.id);
  return issuePatientSession(client, tenantSlug, row.patient_id);
}

export async function LogoutPatientCommand(client: PoolClient, refreshToken: unknown): Promise<void> {
  if (typeof refreshToken !== "string" || !refreshToken) return;
  const row = await lockPatientRefreshToken(client, hashToken(refreshToken));
  if (row) await revokePatientRefreshToken(client, row.id);
}
