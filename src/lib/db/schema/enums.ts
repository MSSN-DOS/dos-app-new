import { pgEnum } from "drizzle-orm/pg-core";

export const roleNameEnum = pgEnum("role_name", [
  "admin",
  "teacher",
  "student",
  "aspirant",
]);

export const identifierTypeEnum = pgEnum("identifier_type", [
  "matric_number",
  "jamb_reg_number",
  "staff_id",
  // Aspirants without a JAMB registration number sign up with a Nigerian mobile
  // number, stored canonical E.164 in `users.identifier` (Board decision 2026-12-09).
  "phone_number",
]);

export const semesterEnum = pgEnum("semester", ["harmattan", "rain"]);

export const scopeTypeEnum = pgEnum("scope_type", [
  "department",
  "faculty",
  "general",
  "interfaculty",
]);

export const questionTypeEnum = pgEnum("question_type", [
  "fill_in_gap",
  "options",
  "essay",
  "multi_answer",
  "numeric",
]);

export const contentStatusEnum = pgEnum("status", ["draft", "published"]);

// Quiz authoring (P12). `private` is the default so a half-built quiz is never
// listed to students, and an existing quiz keeps its current reach on migration.
export const quizVisibilityEnum = pgEnum("quiz_visibility", ["public", "private"]);

// One type serves both "show answers after" and "show result after": the question
// is *when*, and never-immediately-after-the-attempt is covered by `after_release`
// (the existing held-score rule — an Admin still has to release the score).
export const reviewPolicyEnum = pgEnum("review_policy", [
  "never",
  "after_attempt",
  "after_release",
]);

export const quizTypeEnum = pgEnum("quiz_type", ["topic", "course"]);

export const loseFocusPolicyEnum = pgEnum("lose_focus_policy", [
  "ignore",
  "warn",
  "auto_submit",
]);

export const semesterModeEnum = pgEnum("semester_mode", ["auto", "manual"]);

// `video` is a *link* to externally-hosted video (Google Drive, YouTube, Telegram), not an
// upload — nothing lands in Supabase Storage. Teachers may create this one; pdf/article
// remain Admin-only (DESIGN.md §6, Board decision 2026-09-17).
export const contentTypeEnum = pgEnum("content_type", ["pdf", "article", "video"]);
