import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js/mobile";

// Identifier formats are locked in DESIGN.md §2. These two named Zod schemas are the single
// source of truth — reused by both the registration form (client) and the /api/auth/register
// handler (server). Never redefine the regex elsewhere.
//
// Both schemas trim and upper-case before the format check, because the required letters are
// upper-case but people type however their keyboard is set (`21/30gn019`, `202612345678ab`).
// The parsed output is the normalised value, so anything written to the DB is upper-case and
// therefore matchable case-insensitively at sign-in.

// Matric Number: `YY/FF/DD###`
//   YY  2-digit year of entry
//   FF  2-digit faculty code
//   DD  2 uppercase letters, department code
//   ### 3-digit serial number
// e.g. `21/30GN019`
export const matricNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}\/\d{2}[A-Z]{2}\d{3}$/, "Invalid matric number (expected YY/FF/DD###, e.g. 21/30GN019)");

// JAMB Registration Number — one shape only (Board decision 2026-11-10):
//   4-digit year + 8 digits + 2 uppercase letters -> ^\d{12}[A-Z]{2}$
// e.g. `202612345678AB`. The older 8+2 shape was dropped everywhere, aspirants included, so
// an identifier is unambiguous between the two types (matric is the only one with slashes).
export const jambRegNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^\d{12}[A-Z]{2}$/,
    "Invalid JAMB registration number (expected 4-digit year + 8 digits + 2 letters, e.g. 202612345678AB)",
  );

// Discriminates which identifier type a raw string is, based on format. Used when the caller
// hasn't already declared student vs aspirant.
export function identifierTypeFor(value: string): "matric_number" | "jamb_reg_number" | null {
  if (matricNumberSchema.safeParse(value).success) return "matric_number";
  if (jambRegNumberSchema.safeParse(value).success) return "jamb_reg_number";
  return null;
}

// Nigerian mobile number — aspirants without a JAMB registration number sign up with
// this instead (Board decision 2026-12-09). Stored in `users.identifier` as canonical
// E.164 (`+2348031234567`) because that is the only form that is unambiguous and
// matchable at sign-in regardless of how the person types it later.
//
// Validation is delegated to libphonenumber-js (mobile metadata bundle) rather than a
// hand-written regex: Nigerian prefixes are reassigned over time, and a regex would
// silently start rejecting real numbers (or accepting dead ranges).
//
// TODO(needs-board-decision): diaspora applicants. Only Nigerian numbers are accepted
// for now (`parsed.country === "NG"`), so a Nigerian aspirant living abroad cannot
// register with their local number.
export const PHONE_ERROR_MESSAGE = "Enter a valid mobile number, e.g. 0803 123 4567";

export function normalizePhoneNumber(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const parsed = parsePhoneNumberFromString(raw.trim(), "NG");
  if (!parsed) return null;
  // Reject numbers that only parse because the default country was assumed; the
  // written number must itself be Nigerian (or written with +234).
  if (parsed.country !== "NG") return null;
  if (!parsed.isValid()) return null;
  const type = parsed.getType();
  if (type !== "MOBILE" && type !== "FIXED_LINE_OR_MOBILE") return null;
  return parsed.number;
}

// The parsed output is the E.164 string, so callers never have to normalise again.
export const phoneNumberSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizePhoneNumber(value);
    if (normalized === null) {
      ctx.addIssue({ code: "custom", message: PHONE_ERROR_MESSAGE });
      return z.NEVER;
    }
    return normalized;
  });

