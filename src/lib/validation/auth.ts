import { z } from "zod";

import { identifierTypeFor, jambRegNumberSchema, normalizePhoneNumber } from "./identifiers";

// Registration payload. The identifier format is validated against the role the caller chose:
// a Student may supply either a Matric number or a JAMB registration number (Board decision
// 2026-11-10 — whichever they hold today; the other can be attached later from
// /account/identifiers), an Aspirant may supply a JAMB registration number *or* a Nigerian
// mobile number (Board decision 2026-12-09 — most aspirants have not registered for JAMB yet;
// the JAMB number is added later from /account/identifiers). This keeps the single source of
// truth (identifiers.ts) and avoids any second copy of the regexes/phone rules.
//
// `identifier` is upper-cased here, not just format-checked: the parsed value is what the route
// writes to the DB, so normalising at this level is what makes `21/30gn019` store as `21/30GN019`.
// A phone identifier is rewritten to canonical E.164 in the final transform, so the route never
// has to know which form the aspirant typed.
export const registerSchema = z
  .object({
    fullName: z.string().trim().min(1).max(150),
    identifier: z.string().trim().toUpperCase(),
    password: z.string().min(8).max(72),
    role: z.enum(["student", "aspirant"]),
  })
  .superRefine((val, ctx) => {
    if (val.role === "student") {
      if (identifierTypeFor(val.identifier) === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["identifier"],
          message:
            "Enter a valid Matric Number (YY/FF/DD###, e.g. 21/30GN019) or JAMB Registration Number (4-digit year + 8 digits + 2 letters, e.g. 202612345678AB)",
        });
      }
      return;
    }

    // Aspirant: JAMB registration number, or a Nigerian mobile number.
    if (jambRegNumberSchema.safeParse(val.identifier).success) return;
    if (normalizePhoneNumber(val.identifier) !== null) return;

    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["identifier"],
      message:
        "Enter a valid JAMB Registration Number (4-digit year + 8 digits + 2 letters, e.g. 202612345678AB) or a valid mobile number (e.g. 0803 123 4567)",
    });
  })
  .transform((val) => {
    if (val.role !== "aspirant") return val;
    const phone = normalizePhoneNumber(val.identifier);
    // Stored in exactly one format (E.164) so sign-in can match every way it is typed.
    return phone === null ? val : { ...val, identifier: phone };
  });

export const loginSchema = z.object({
  identifier: z.string().trim(),
  password: z.string().min(1),
});

// Attaching the second identifier to an existing Student account. The shape decides which column
// fills, so a bad value has to fail here rather than reach the route unresolved. Upper-cased for
// the same reason as registration: the route writes the parsed value straight to the column.
export const addIdentifierSchema = z
  .object({
    identifier: z.string().trim().toUpperCase().min(1, "Enter the identifier you want to add"),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (identifierTypeFor(val.identifier) === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message:
          "Enter a valid Matric Number (YY/FF/DD###, e.g. 21/30GN019) or JAMB Registration Number (4-digit year + 8 digits + 2 letters, e.g. 202612345678AB)",
      });
    }
  });

// Changing your own password. There is no self-service reset by design (no email/SMS for MVP),
// so knowing the current password is the only proof of ownership we have.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(72),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.currentPassword === val.newPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "Choose a password different from your current one",
      });
    }
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AddIdentifierInput = z.infer<typeof addIdentifierSchema>;
