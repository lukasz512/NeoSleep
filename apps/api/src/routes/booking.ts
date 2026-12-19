import { Router, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { bookingLimiter } from "../middleware/rateLimiter.js";
import { getSlots, bookSlot } from "../services/googleCalendar.js";
import { withTenant, tenantSlugFromHost } from "../db.js";
import { UpsertPublicLeadCommand } from "../commands/lead.js";
import { sendContactEmail, sendDemoBookingConfirmationEmail } from "../mailer.js";
import { localeForCountry } from "../utils/patientEmailLocale.js";
import { ValidationError } from "../errors.js";
import type { RequestWithId } from "../middleware/requestId.js";

const BRIEF_MAX_ITEMS = 12;
const BRIEF_MAX_LEN = 60;

/** The services a visitor picked, cleaned: strings only, trimmed, capped. Anything else is dropped. */
export function cleanBrief(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, BRIEF_MAX_LEN))
    .filter(Boolean)
    .slice(0, BRIEF_MAX_ITEMS);
}

/**
 * CORE-627: a neoCRM demo is a different product, so no NeoSleep lead is written. The calendar
 * event already succeeded; the notification mails are best-effort and never fail the response.
 */
async function notifyNeoCrmBooking(
  body: { start?: string; phone?: string; lang?: string; brief?: unknown },
  who: { fullName: string; firstName: string; lastName: string; email: string; institution: string },
  meetLink: string | undefined
): Promise<void> {
  const brief = cleanBrief(body.brief);
  // each mail on its own, so a failed notification never costs the visitor their confirmation
  try {
    await sendContactEmail(`New neoCRM demo booking — ${who.fullName || who.email}`, [
      ["Name", who.fullName || "—"],
      ["Company", who.institution || "—"],
      ["Phone", body.phone || "—"],
      ["Email", who.email || "—"],
      ["Meeting time (CET)", new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" }).format(new Date(body.start as string))],
      ["Brief", brief.length ? brief.join(", ") : "—"],
    ]);
  } catch (err) {
    console.error("[booking] neoCRM notification email failed (booking itself still succeeded):", err);
  }
  try {
    await sendDemoBookingConfirmationEmail(
      who.email,
      { start: body.start as string, meetLink },
      { firstName: who.firstName, lastName: who.lastName, language: body.lang === "en" ? "en" : "mx", region: null },
      "neocrm"
    );
  } catch (err) {
    console.error("[booking] neoCRM confirmation email failed (booking itself still succeeded):", err);
  }
}

/** Public, unauthenticated — powers the booking widget on neosleepcare.com/for-professionals. */
export const bookingRouter: import("express").Router = Router();

bookingRouter.get(
  "/booking/slots",
  bookingLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const daysParam = typeof req.query.days === "string" ? parseInt(req.query.days, 10) : undefined;
    // 45 business days covers the ~2-month booking horizon enforced in googleCalendar.ts.
    const days = Number.isFinite(daysParam) && daysParam! > 0 && daysParam! <= 45 ? daysParam : undefined;
    const slots = await getSlots({ days });
    res.json({ slots });
  })
);

bookingRouter.post(
  "/booking/book",
  bookingLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as {
      start?: string;
      end?: string;
      leadId?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      phone?: string;
      institution?: string;
      city?: string;
      countryCode?: string;
      /** CORE-627: "neocrm" = booked from the neoCRM page; everything else is the NeoSleep widget. */
      kind?: string;
      /** neoCRM only: page language ("es" | "en") and the services the visitor picked in the brief. */
      lang?: string;
      brief?: unknown;
    };
    const isNeoCrm = body.kind === "neocrm";
    if (typeof body.start !== "string" || typeof body.end !== "string") {
      throw new ValidationError("start and end are required");
    }

    const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 80) : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 80) : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const institution = typeof body.institution === "string" ? body.institution.trim().slice(0, 120) : "";
    const fullName = `${firstName} ${lastName}`.trim();

    const booked = await bookSlot({ start: body.start, end: body.end, name: fullName, email, kind: isNeoCrm ? "neocrm" : undefined });

    if (isNeoCrm) {
      await notifyNeoCrmBooking(body, { fullName, firstName, lastName, email, institution }, booked.meetLink);
      res.status(201).json(booked);
      return;
    }

    // Lead capture + confirmation emails are secondary to the calendar event
    // that already succeeded above — log and move on, never fail the
    // response over them (the meeting is real either way).
    try {
      const slug = tenantSlugFromHost(req.hostname);
      const requestId = (req as RequestWithId).requestId;
      const lead = await withTenant(slug, (client) =>
        UpsertPublicLeadCommand(
          client,
          {
            leadId: body.leadId,
            first_name: firstName,
            last_name: lastName,
            email,
            phone: body.phone,
            institution,
            city: body.city,
            country_code: body.countryCode,
          },
          { requestId }
        )
      );

      const meetingTimeCET = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Warsaw",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(body.start));

      await sendContactEmail(`New demo booking — ${fullName || email}`, [
        ["Name", fullName || "—"],
        ["Clinic", institution || "—"],
        ["Phone", body.phone || "—"],
        ["Email", email || "—"],
        ["City", body.city || "—"],
        ["Country", body.countryCode || "—"],
        ["Meeting time (CET)", meetingTimeCET],
        ["Lead", lead.id],
      ]);

      await sendDemoBookingConfirmationEmail(
        email,
        { start: body.start, meetLink: booked.meetLink },
        { firstName, lastName, language: localeForCountry(body.countryCode), region: body.countryCode }
      );
    } catch (err) {
      console.error("[booking] lead capture / confirmation email failed (booking itself still succeeded):", err);
    }

    res.status(201).json(booked);
  })
);
