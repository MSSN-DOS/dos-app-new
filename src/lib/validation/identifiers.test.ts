import { describe, expect, it } from "vitest";

import {
  identifierTypeFor,
  jambRegNumberSchema,
  matricNumberSchema,
  normalizePhoneNumber,
  PHONE_ERROR_MESSAGE,
  phoneNumberSchema,
} from "./identifiers";

describe("matricNumberSchema", () => {
  it("accepts a valid matric number", () => {
    expect(matricNumberSchema.safeParse("21/30GN019").success).toBe(true);
  });

  it("trims surrounding whitespace before validating", () => {
    expect(matricNumberSchema.safeParse("  21/30GN019  ").success).toBe(true);
  });

  it("rejects wrong year width", () => {
    expect(matricNumberSchema.safeParse("211/30GN019").success).toBe(false);
  });

  it("accepts lowercase department letters and returns them upper-cased", () => {
    expect(matricNumberSchema.parse("21/30gn019")).toBe("21/30GN019");
  });

  it("rejects wrong serial width", () => {
    expect(matricNumberSchema.safeParse("21/30GN19").success).toBe(false);
  });

  it("rejects a JAMB-shaped value", () => {
    expect(matricNumberSchema.safeParse("202612345678AB").success).toBe(false);
  });
});

describe("jambRegNumberSchema", () => {
  it("accepts the 12-digit-year + 8-digit + 2-letter shape", () => {
    expect(jambRegNumberSchema.safeParse("202612345678AB").success).toBe(true);
  });

  it("trims surrounding whitespace before validating", () => {
    expect(jambRegNumberSchema.safeParse("  202612345678AB  ").success).toBe(true);
  });

  it("rejects the legacy 10-char 8+2 shape", () => {
    expect(jambRegNumberSchema.safeParse("12345678AB").success).toBe(false);
  });

  it("accepts lowercase trailing letters and returns them upper-cased", () => {
    expect(jambRegNumberSchema.parse("202612345678ab")).toBe("202612345678AB");
  });

  it("rejects a 13-digit value", () => {
    expect(jambRegNumberSchema.safeParse("2026123456789AB").success).toBe(false);
  });

  it("rejects a one-letter suffix", () => {
    expect(jambRegNumberSchema.safeParse("202612345678A").success).toBe(false);
  });

  it("rejects a matric-shaped value", () => {
    expect(jambRegNumberSchema.safeParse("21/30GN019").success).toBe(false);
  });
});

describe("normalizePhoneNumber", () => {
  // Every one of these is the same Nigerian mobile number typed differently. All must land on
  // the same canonical E.164 string, because that exact string is what `users.identifier` holds
  // and what sign-in looks up (Board decision 2026-12-09).
  it.each([
    "0803 123 4567",
    "803-123-4567",
    "+234 803 123 4567",
    "2348031234567",
    "(0803) 1234567",
    "  0803 123 4567  ",
    "+2348031234567",
  ])("normalises %s to +2348031234567", (raw) => {
    expect(normalizePhoneNumber(raw)).toBe("+2348031234567");
  });

  it.each(["0701 234 5678", "0901 234 5678", "0806 123 4567", "0705 123 4567"])(
    "accepts another valid mobile prefix (%s)",
    (raw) => {
      expect(normalizePhoneNumber(raw)).not.toBeNull();
    },
  );

  it("rejects an empty value", () => {
    expect(normalizePhoneNumber("")).toBeNull();
    expect(normalizePhoneNumber("   ")).toBeNull();
  });

  it("rejects a value containing letters", () => {
    expect(normalizePhoneNumber("0803123456a")).toBeNull();
    expect(normalizePhoneNumber("0803abc4567")).toBeNull();
  });

  it("rejects a number that is too short", () => {
    expect(normalizePhoneNumber("0803 123 456")).toBeNull();
  });

  it("rejects a number that is too long", () => {
    expect(normalizePhoneNumber("0803 123 45678")).toBeNull();
  });

  it("rejects a Nigerian landline", () => {
    expect(normalizePhoneNumber("+234 1 271 0000")).toBeNull();
    expect(normalizePhoneNumber("01 271 0000")).toBeNull();
  });

  it("rejects a valid mobile number from another country", () => {
    expect(normalizePhoneNumber("+447911123456")).toBeNull();
  });
});

describe("phoneNumberSchema", () => {
  it("returns the canonical E.164 string", () => {
    expect(phoneNumberSchema.parse("0803 123 4567")).toBe("+2348031234567");
  });

  it("reports the shared user-facing error message for an invalid number", () => {
    const result = phoneNumberSchema.safeParse("0803 123 456");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(PHONE_ERROR_MESSAGE);
  });
});

describe("identifierTypeFor", () => {
  it("returns matric_number for a matric value", () => {
    expect(identifierTypeFor("21/30GN019")).toBe("matric_number");
  });

  it("returns jamb_reg_number for a JAMB value", () => {
    expect(identifierTypeFor("202612345678AB")).toBe("jamb_reg_number");
  });

  it("returns null for a phone number — phone is resolved by casing, not this helper", () => {
    expect(identifierTypeFor("0803 123 4567")).toBeNull();
    expect(identifierTypeFor("+2348031234567")).toBeNull();
  });

  it("returns null for the legacy 8+2 JAMB shape", () => {
    expect(identifierTypeFor("12345678AB")).toBeNull();
  });

  it("returns null for a value matching neither format", () => {
    expect(identifierTypeFor("not-an-id")).toBeNull();
  });

  it("recognises both formats typed in lowercase", () => {
    expect(identifierTypeFor("21/30gn019")).toBe("matric_number");
    expect(identifierTypeFor("202612345678ab")).toBe("jamb_reg_number");
  });
});
