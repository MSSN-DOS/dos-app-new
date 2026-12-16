"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { PasswordInput } from "@/components/auth/password-input";
import { ApiError } from "@/lib/auth/client-fetch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import {
  identifierTypeFor,
  jambRegNumberSchema,
  normalizePhoneNumber,
} from "@/lib/validation/identifiers";
import { toast } from "sonner";

export function RegisterForm({ role }: { role: "student" | "aspirant" }) {
  const { register } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A Student may sign up with either identifier they already hold (Board decision 2026-11-10);
  // the other one can be attached later from /account/identifiers. An Aspirant may sign up with
  // their JAMB registration number or, if they have not registered for JAMB yet, a mobile number
  // (Board decision 2026-12-09) — the JAMB number is added later from the account menu.
  const idLabel =
    role === "student"
      ? "Matric Number or JAMB Registration Number"
      : "JAMB Registration Number or Phone Number";
  const idHint =
    role === "student"
      ? "Either works — Matric YY/FF/DD### (e.g. 21/30GN019) or JAMB 4-digit year + 8 digits + 2 letters (e.g. 202612345678AB). You can add the other one after signing up."
      : "Not registered yet? Use your mobile number (e.g. 0803 123 4567) and add your JAMB number later from your account menu. JAMB format: 4-digit year + 8 digits + 2 letters (e.g. 202612345678AB).";

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = "Enter your full name as it appears on your records";
    if (role === "student") {
      if (identifierTypeFor(identifier) === null) {
        errs.identifier =
          "Enter a valid Matric Number (YY/FF/DD###, e.g. 21/30GN019) or JAMB Registration Number (4-digit year + 8 digits + 2 letters, e.g. 202612345678AB)";
      }
    } else {
      const jambRes = jambRegNumberSchema.safeParse(identifier);
      if (!jambRes.success && normalizePhoneNumber(identifier) === null) {
        errs.identifier =
          "Enter a valid JAMB Registration Number (4-digit year + 8 digits + 2 letters, e.g. 202612345678AB) or a valid mobile number (e.g. 0803 123 4567)";
      }
    }
    if (password.length < 8) errs.password = "Use at least 8 characters";
    if (confirm !== password) errs.confirm = "Passwords do not match — re-enter the same password";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({ fullName: fullName.trim(), identifier: identifier.trim(), password, role });
      toast.success("Account created");
      router.push("/onboarding");
    } catch (err) {
      let msg: string;
      if (err instanceof ApiError) {
        if (err.code === "CONFLICT" || err.status === 409) msg = "An account with this identifier already exists.";
        else if (err.status === 422) msg = err.details ? String(err.message) : err.message;
        else if (err.status === 429) msg = "Too many attempts. Try again in a minute.";
        else if (err.status >= 500) msg = "Service temporarily unavailable. Try again.";
        else msg = err.message;
      } else if (err instanceof TypeError) {
        msg = "Network error. Check your connection and try again.";
      } else {
        msg = "Something went wrong. Try again.";
      }
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="fullName">
          Full name <span aria-hidden="true" className="text-destructive">*</span>
        </Label>
        <Input
          id="fullName"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          maxLength={100}
          autoComplete="name"
          aria-invalid={Boolean(fieldErrors.fullName) || undefined}
          aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined}
          className="wrap-break-word"
        />
        {fieldErrors.fullName ? (
          <p id="fullName-error" role="alert" className="wrap-break-word text-sm text-destructive">{fieldErrors.fullName}</p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="identifier">
          {idLabel} <span aria-hidden="true" className="text-destructive">*</span>
        </Label>
        <Input
          id="identifier"
          value={identifier}
          // Both formats require upper-case letters; convert as they type rather than bouncing
          // them back with a format error over a lower-case `gn`. The server normalises too.
          onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
          required
          maxLength={24}
          autoComplete="username"
          inputMode="text"
          aria-invalid={Boolean(fieldErrors.identifier) || undefined}
          aria-describedby={fieldErrors.identifier ? "identifier-error identifier-hint" : "identifier-hint"}
          className="wrap-break-word"
        />
        <p id="identifier-hint" className="wrap-break-word text-xs text-muted-foreground">{idHint}</p>
        {fieldErrors.identifier ? (
          <p id="identifier-error" role="alert" className="wrap-break-word text-sm text-destructive">{fieldErrors.identifier}</p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">
          Password <span aria-hidden="true" className="text-destructive">*</span>
        </Label>
        <PasswordInput
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          maxLength={128}
          autoComplete="new-password"
          aria-invalid={Boolean(fieldErrors.password) || undefined}
          aria-describedby={fieldErrors.password ? "password-error" : undefined}
        />
        {fieldErrors.password ? (
          <p id="password-error" role="alert" className="wrap-break-word text-sm text-destructive">{fieldErrors.password}</p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">
          Confirm password <span aria-hidden="true" className="text-destructive">*</span>
        </Label>
        <PasswordInput
          id="confirm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          maxLength={128}
          autoComplete="new-password"
          aria-invalid={Boolean(fieldErrors.confirm) || undefined}
          aria-describedby={fieldErrors.confirm ? "confirm-error" : undefined}
        />
        {fieldErrors.confirm ? (
          <p id="confirm-error" role="alert" className="wrap-break-word text-sm text-destructive">{fieldErrors.confirm}</p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" aria-live="assertive" className="wrap-break-word rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={submitting} aria-busy={submitting} className="w-full min-h-11">
        {submitting ? (
          <>
            <Spinner />
            Creating account…
          </>
        ) : (
          "Create account"
        )}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <a href="/login" className="text-primary underline underline-offset-4">
          Log in
        </a>
      </p>
    </form>
  );
}
