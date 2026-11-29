# STATE.md

Single source of truth for "what's actually done." One row per `PLAN.md` task ID. Check a box only when the code is written, `pnpm lint` / `pnpm typecheck` / `pnpm test` all pass, and (where `PLAN.md` calls for it) tests exist. Add a one-line note under any task where something was flagged rather than resolved (see `AGENTS.md` §6) — don't leave that context only in a commit message.

Page-building tasks each have a matching spec in `.agents/design/` (indexed at `.agents/design/README.md`) — same Task ID cross-referenced both places.

Work top to bottom. Don't check a later phase's box before every task above it in an earlier phase is checked, unless `PLAN.md` explicitly says a task can run out of order.

---

## Phase 0 — Project scaffold & tooling
- [x] P0-1 — Next.js App Router + TypeScript strict + pnpm init
- [x] P0-2 — Tailwind + shadcn/ui + design tokens (light/dark)
- [x] P0-3 — Drizzle config + Supabase connection
- [x] P0-4 — ESLint + Prettier + lint/typecheck scripts
- [x] P0-5 — Vitest config + test scripts
- [x] P0-6 — GitHub Actions CI
- [x] P0-7 — `.env.example`
- [x] P0-8 — Base layout + theme provider + placeholder home page
- [x] P0-9 — (optional) Supabase dev-project MCP connection, read-only, per AGENTS.md §7
  - Boxes verified against commit `fb1a1f5` + lint/typecheck/test run on 2026-08-24 (all green); they were done but never ticked.

## Phase 1 — Database schema & auth foundations
- [x] P1-1 — Drizzle schema translated from `DOS-Site-Database-Schema.sql` (+ 2 deltas)
- [x] P1-2 — First migration applied to a real Supabase project
- [x] P1-2a — RLS lockdown: revoke anon/authenticated grants + deny-all RLS on every table (closes PostgREST side-door, see DESIGN.md §11)
  - Connection role confirmed `postgres` with `rolbypassrls = true` (so RLS never affects app traffic). Verified on `dos-site-dev`: RLS enabled on all 25 public tables, 25 deny-all policies, 0 anon/authenticated grants on `public` (the residual 58 grants in `role_table_grants` are Supabase's own `storage`/`auth` tables, not our data). The `REVOKE` block is the one sanctioned hand-edit of the generated migration — Drizzle's DSL can't express grants, and DESIGN.md §11 requires it in the same migration as the RLS enable.
- [x] P1-3 — Seed script (roles + bootstrap Admin)
- [x] P1-4 — Password hashing util + identifier validation schemas + tests
- [x] P1-5 — JWT sign/verify + `requireAuth()` guard + shared error handler
- [x] P1-6 — `POST /api/auth/register`, `POST /api/auth/login`
- [x] P1-7 — Client auth: localStorage storage, fetch wrapper, auth context
- [x] P1-8 — `/login`, `/register/student`, `/register/aspirant` pages
  - Auth UI refactored to shadcn primitives (Card/Input/Label) instead of raw HTML.
  - 2026-09-15: password fields gained a show/hide eye toggle (`components/auth/password-input.tsx`) on `/login` and both `/register` pages (password + confirm).
  - 2026-08-24 Board feedback pass: auth screens + landing redesigned — khatam-lattice signature (`components/ui/geo-lattice.tsx`), dark `--input`/`--border` contrast raised, landing got real CTAs + two-track cards, in-button submit spinner. `DESIGN.md` §12 expanded with type scale / spacing / elevation / states so the next screen isn't designed from five HSL variables and a hope.
- [x] P1-9 — `POST /api/auth/onboarding` + `/onboarding` page (full e2e check deferred to P2-8)
  - Onboarding form refactored to shadcn Select primitives; cascading selects tolerant of missing P2 structure endpoints (show "not available yet" empty state).
  - 2026-08-24 UI pass: moved into the shared AuthCard shell (lattice + eyebrow), proper loading/error/retry states for structure fetches, associated labels, in-button spinner.
  - Bootstrap Admin login verified against dev DB + `POST /api/auth/login` (seeded `ADM/2026/001`, role=admin, JWT returned).

## Phase 2 — Academic structure (Admin) & role-guarded shells
- [x] P2-1 — Admin route group shell + nav
  - `src/app/(admin)/admin/layout.tsx` + shared `RequireRole` client guard (`src/components/auth/require-role.tsx`) — reusable for P2-2's shells. Placeholder `/admin` page until P8-2.
  - 2026-08-24: rebuilt shell on the **shadcn `sidebar` primitive** (generated via `pnpm dlx shadcn@latest add sidebar`). Mobile-first: `SidebarTrigger` opens an off-canvas Sheet drawer on phones; fixed icon-rail on `md+`. Logo placeholder + Lucide icons per nav item. Added `TooltipProvider` to root layout (sidebar dep). shadcn `icon-sm` button size added so generated sheet/sidebar compile.
- [x] P2-2 — Teacher/Student/Aspirant route group shells
  - `(teacher)` group with Dashboard/Topics/Questions/Quizzes/Results nav; Student + Aspirant share one `(student-aspirant)` group (same URLs `/dashboard` `/history` `/resources`, same 3-item nav) guarded by `RequireRole roles={["student","aspirant"]}`. Shared `AppSidebar` (`components/shell/app-sidebar.tsx`) reuses the admin sidebar's mobile-first pattern (off-canvas Sheet below `md`). `RequireRole` extended to accept multiple roles.
  - FLAGGED (AGENTS.md §6), resolved 2026-08-24 in P2-8: the missing-profile redirect guard now lives in `components/auth/onboarding-guard.tsx` (uses `GET /auth/onboarding`, which already answers 404 for a missing profile — no `/api/me` needed). Wired into `(student-aspirant)/layout.tsx`.
  - 2026-09-15: admins got their own authoring pages in the admin shell — `/admin/topics`, `/admin/questions`, `/admin/quizzes` (+ `[id]` builder) — rendering the same views as teachers via `components/teaching/` (the APIs were already admin+teacher guarded). The admin nav no longer links into `/teacher/*`, so an admin managing quizzes stays in the admin shell; admin dashboard gained a "Build a Quiz" quick action.
- [x] P2-3 — `/admin/structure/levels` CRUD
  - Endpoint unit tests added per Board request (2026-08-24): route handlers tested directly in colocated `route.test.ts` files, DB mocked at `@/lib/db` via `src/lib/testing/route-test.ts` helpers. Same pattern applies to every new endpoint.
- [x] P2-4 — `/admin/structure/faculties` CRUD
  - Mirrors P2-3 exactly (API + page + colocated `route.test.ts`); DELETE blocked 409 on department/course/course_faculties references.
- [x] P2-9 — Adopt TanStack Query for client server-state (decided 2026-08-24)
  - `@tanstack/react-query` added; shared provider (`components/providers/query-provider.tsx`) mounted in root layout. Levels, faculties, and onboarding pages refactored from `useEffect`+`useState` fetch loops to `useQuery`/`useMutation` over `apiFetch`. Rule codified in AGENTS.md §1; endpoint-test pattern (colocated `route.test.ts`, `src/lib/testing/route-test.ts` helpers, 401/403/happy/422/409 coverage) codified in AGENTS.md §5.
- [x] P2-5 — `/admin/structure/departments` CRUD
  - API (GET list grouped with `levelIds`, POST/PATCH with `department_levels` set-replace on save, DELETE blocked 409 on courses/student-profiles refs) + page with faculty filter, faculty Select, and levels checkbox multi-select. Colocated `route.test.ts` for both endpoints; shadcn `checkbox` primitive added.
- [x] P2-6 — `/admin/structure/courses` CRUD (4 scope types + interfaculty picker)
  - API (GET list grouped with `facultyIds`, POST/PATCH with `course_faculties` set-replace on save, DELETE blocked 409 on quizzes/questions/content-items refs) + page with department/level/semester filters, semester toggle, scope-reactive field block (department select / faculty select / faculties checkbox grid ≥2), and a Zod `superRefine` mirror of the DB `courses_scope_check`. Colocated `route.test.ts` for both endpoints.
- [x] P2-7 — `/admin/teachers` create/list
  - API (GET list with published-quiz counts via flat rows counted in JS, POST creates user with `identifier_type='staff_id'` + bcrypt-hashed initial password, PATCH `[id]` deactivate/reactivate — never hard-delete, authorship refs) + page with Add-teacher dialog and Deactivate/Reactivate toggle. Colocated `route.test.ts` for both endpoints; `stubSelect` helper extended to support `.innerJoin()`/`.leftJoin()` chains and `.where().orderBy()`.
  - TODO(needs-board-decision): DESIGN.md does not lock a staff-ID format (wireframe shows "STF-014" but states no rule); validation is lenient (1–50 chars, trimmed). Tighten if the Board sets a format.
  - **Reworked 2026-09-19 (Board iteration, supersedes the manual ID/password fields above):** staff IDs are now generated (`STF-001`…) via `src/lib/teachers/staff-id.ts` (skips non-`STF-` ids, dedupes) and the initial password is generated (`src/lib/teachers/password.ts`, 12 chars, no `I/O/l/0/1`) — neither is admin-chosen anymore. POST takes `{ fullName, courseIds?, jambSubjectIds? }` (superRefine: ≥1 total), verifies the subjects exist (404), and writes the `teacher_subjects` assignment rows in the same transaction as the user; concurrent create collisions retry up to 3× on PG `23505` with the next sequential id. The plaintext password is returned **once** on the 201 and never again (list never exposes it). Admin page shows Id/name/subjects/status + Edit (name + subject set-replace via PATCH, which requires `courseIds` **and** `jambSubjectIds` together) + Deactivate/Reactivate; the one-time credentials modal prints the Board's exact message and warns it is shown once.
  - Teaching scope (`src/lib/auth/teaching-scope.ts`, unit-tested): every teacher authoring write (`questions`, `questions/[id]`, `bulk`, `quizzes`, `topics`, `topics/[id]`, `resources`) resolves the caller's assignments before writing and 403s a payload outside them; a teacher with none fails closed. `/api/teacher/subjects` feeds all four authoring pickers (`components/teaching/use-authoring-subjects.ts`) — admin gets the whole catalogue, teacher only what's assigned, so a picker can't offer what the write endpoints reject.
  - `teacher_subjects` schema (`src/lib/db/schema/teachers.ts`) ships RLS + deny-all `anon`/`authenticated` policy; migration `drizzle/0007_worthless_swarm.sql` generated **and applied** to the dev DB. The aggregate REVOKE layer lives in 0001's default-privileges so this table needs only the per-table policy.
  - `POST /api/auth/change-password` (role-agnostic, requires current password) was already added; UI now exists at `/account/password` (shared header user-menu "Change password" entry) so a teacher can rotate their one-time password, per the credentials modal's instruction.
  - Gate: full suite 60 files / 694 tests green, `pnpm typecheck` clean, lint clean on changed files.
- [x] P2-8 — Onboarding flow verified end-to-end against real structure data
  - 2026-08-24, verified in-browser against dev DB: Admin created level/faculty/department through the UI; student registered → onboarded (Science → Mathematics → 100L) → `/dashboard`; already-onboarded revisit of `/onboarding` redirects away; aspirant registered (`jamb_reg_number`) → aspiration select → `/dashboard`; profile rows confirmed in DB.
  - Bug fixed en route: the onboarding page fetched option lists from `/admin/structure/*` (admin-only → 403 for students/aspirants). Added read-only `GET /api/structure/faculties|departments|levels` endpoints (any authenticated user; optional `facultyId`/`departmentId` filters) with colocated tests, and repointed the page. Also unwrapped their `{ data }` envelope in the page's queryFns — a shape mismatch there crashed rendering with `items.map is not a function`.
  - Implemented the deferred P2-2 guard: `OnboardingGuard` in `(student-aspirant)/layout.tsx` redirects to `/onboarding` when `GET /auth/onboarding` answers 404 (verified both directions in-browser).
  - **2026-11-12 (Board iteration): real University of Ilorin structure loaded.** `src/scripts/data/unilorin-structure.ts` holds the full 16 faculties / 114 departments list verbatim from the Board's spreadsheet; `pnpm db:import:structure` (`src/scripts/import-structure.ts`) loads it idempotently — re-running adds nothing. Not wired into `db:seed`, deliberately: seed stays 4 roles + bootstrap admin. `short_name`/`display_order` were dropped as unnecessary — the faculty numbering 1–16 is exactly alphabetical and each department list is alphabetical too, so `asc(name)` already reproduces the Board's order.
    - **Board answer 2026-11-13: only 100 and 200 are served.** `LEVEL_VALUES` is now `[100, 200]`, so the import links every department to exactly those two and the onboarding level picker offers nothing else. The `levels` table keeps its other rows (300 is FK-free but 400 is referenced by an existing Course), so nothing is destroyed — `GET /api/structure/levels?departmentId=` joins `department_levels`, so an unlinked level simply never appears, and `POST /api/auth/onboarding` already rejects a level that isn't linked to the chosen department. Re-run `pnpm db:import:structure --prune-levels` to undo stray links (the flag is opt-in because the default import must never delete an Admin's deliberate 300+ link).
    - The source spreadsheet carries its own caveat: "UNILORIN's current website presents 13 faculties and 3 Colleges of Health Sciences, while its 2024–2028 University Calendar describes 16 faculties. Confirm exact department names with the University before using this as an official admissions list." Structure stays editable in the Admin UI for exactly that reason.
  - **2026-11-12 (Board iteration): one shared `StructurePicker` replaces the dropdowns.** `components/structure/structure-picker.tsx` + pure helpers in `structure-options.ts` (unit-tested: filtering across label *and* group, and consecutive-run grouping that never reorders). Bottom sheet on phones, popover at `md:+`, pinned search, sticky section headers, live "N results" count, ≥44px rows, check + `aria-pressed` on the selection. The aspirant list is the one flat 114-row fetch grouped client-side by faculty (every row already carries `facultyId`, so no API change) and searching matches department *or* faculty name — typing "engineering" surfaces every engineering department. The defect this fixes: a 114-row `Popover + Command` list on a phone showed ~6 rows with the keyboard covering the rest, and the aspirant path fetched with no `facultyId`, so the departments arrived flat and ungrouped.

## Phase 3 — Question bank & quizzes (Teacher)
- [x] P3-1 — Topics CRUD (Admin + Teacher)
  - API under `/api/teacher/topics` (`requireAuth(["admin","teacher"])`): GET list joined to courses for the code (optional `?courseId=` filter), POST with per-course title-uniqueness → 409 and `created_by` from the session, PATCH `[id]`, DELETE `[id]` blocked 409 on quiz/question references. New read-only `GET /api/structure/courses` (any authenticated user) backs the course picker. Page `/teacher/topics` — course Select gates the list and Add button; colocated `route.test.ts` for all three endpoints.
- [x] P3-2 — Question bank draft/publish validation split, both question types
  - `questionDraftSchema` (lenient — even an empty body saves; only the course-vs-JAMB track XOR is enforced) vs `questionPublishSchema` (strict — text required, options questions need ≥2 filled options with exactly one correct, fill-in-gap needs ≥1 blank each with an accepted answer) in `src/lib/validation/questions.ts`; the request's `status` field picks the schema (two schemas, no bypass flag).
  - `/api/teacher/questions` GET (filterable by courseId/jambSubjectId/type/status) + POST, `[id]` PATCH (options/blanks set-replaced on save) + DELETE (409-blocked on quiz attachments and recorded answers). Colocated `route.test.ts` for both endpoints (39 tests).
- [x] P3-3 — `/teacher/questions` editor UI
  - Editor dialog with type toggle (locked once created), bold/sub/superscript toolbar over a `contentEditable` body, options list with single-correct radio, FIG blanks with add/remove, course/topic vs JAMB-subject track toggle. "Publish" stays disabled with a live blocker list mirroring the publish schema; "Save as draft" always available. List filters by course/type/status; status shown as a pill per row.
  - Backing endpoints: `GET /api/teacher/questions/[id]` detail (row + options + blanks) and read-only `GET /api/jamb/subjects`; both colocated-tested.
  - Verified in-browser with a teacher account: fill-in-gap published, options question drafted then edited back with text/options/correct-radio intact, live publish blockers update while typing, filters narrow the list correctly.
  - Two bugs found during browser verification and fixed: the contentEditable had no `onInput`, so publish blockers never reacted to typing; edit seeding used `setTimeout(0)`, which could fire before Radix mounts the dialog content — seeding now happens in the ref callback via a pending-body holder.
  - **2026-11-12 (Board iteration, QuizBoot): authoring UI rebuilt in three slices.** Slice A ships the editor: an "Add question" click opens a **type chooser** dialog (two cards — Fill-in-the-gap, Multiple choice — and nothing else, because those are the only two types the schema has), then the editor opens on the chosen type. The editor is one fixed header + one scroll region + a sticky footer, so the publish blockers are always visible as a list rather than a tooltip. Options are letter-badged A–H with a `CORRECT` chip on the answer and `SELECT AS ANSWER` on the rest; "add" rows are full-width dashed buttons. QuizBoot's "Reason" field, per-question marks, and its extra types (True/False, Passage, Essay, Audio) are **not** copied — there is no schema behind them.
  - 2026-09-15: Bulk add gained a Fill-in-gap/Options type toggle (options rows: one per Tab column, correct one prefixed `*`; parser in `lib/questions/bulk-rows.ts`, 15 tests), a Tab-inserts-column-separator fix plus an "Insert separator" button for phones, and Chemistry/Physics/Mathematics symbol palettes that insert at the caret.
- [x] P3-4 — `/teacher/quizzes` list + create (Topic vs. Course)
  - `quizCreateSchema` (src/lib/validation/quizzes.ts) mirrors both DB checks: XOR course/JAMB track, topic quiz requires a topic and forbids a week start, course quiz requires a Saturday `weekStart` in YYYY-MM-DD. POST inserts a draft shell with `timeLimitMinutes: 30` / `passMark: 50` placeholders (builder edits them in P3-5); `questionCount` uses the DB default 50. GET supports `?type=` / `?courseId=` filters with left joins so JAMB quizzes keep their row.
  - Page: type toggle + course/JAMB track toggle, topic Select gated on course choice, week-start date input for course quizzes; "Create & continue" routes straight into the builder. List rows show type · code/subject · week · count with a status pill; filters by type/course.
  - Verified in-browser as teacher: created "Algebra Basics" course quiz for MAT 101, week 2026-08-29 → redirected to builder URL, row listed correctly (`Course Quiz · MAT 101 · 2026-08-29 · 50 questions`, Draft), DB row confirmed with defaults intact.
- [x] P3-5 — `/teacher/quizzes/[id]` builder (attach questions, config)
  - API: `GET/PATCH /api/teacher/quizzes/[id]` (detail includes attached questions; PATCH enforces course-quiz rules route-level — fixed 50 questions, required Saturday week start, topic quizzes reject a week start via `quizUpdateSchema`), `POST .../questions` attach (409 on duplicate link), `DELETE .../questions/[questionId]` detach (404 when not attached), `POST .../publish` (gates on attached count vs `questionCount`). Added `?topicId=` filter to the question-bank list for the builder's topic filter. Colocated tests for all four endpoints.
  - Builder page: settings form (question count locked at 50 and read-only for course quizzes, free-form for topic quizzes; multiple attempts checkbox; lose-focus select; week-start only on course quizzes) + bank panel with topic/type filters, add/remove rows, live "N of M attached" blockers box driving the disabled Publish button.
  - Verified in-browser as teacher: attach/detach updates counts without a reload (fixed an invalidate key mismatch — detail key uses the string `useParams` id, invalidations were passing the numeric id), config save persists after reload, publish stays blocked with an accurate "Attach N more" message, topic quiz created end-to-end (free-form count target respected).
  - Bug found during verification: `quizCreateSchema.weekStart` rejected explicit `null`, so topic-quiz creation from the UI failed with 422 — schema now `.nullish()`.
- [x] P3-6 — `GET /api/quizzes` scoped list (Student + Aspirant)
  - Built the missing `getActiveSemester()` resolver first (`lib/semester/`): `SESSION_CALENDAR` dates + `resolveSemesterForDate` pure function (gap fallbacks per DESIGN.md §8) + manual-override support from `semesterSettings`; unit-tested including both gap fallbacks and override precedence.
  - Route: aspirants get published JAMB-subject quizzes flat; students get published course quizzes matching their level, active semester, and scope visibility (department → their dept; faculty/general/interfaculty rules via `course_faculties`); no student profile → 404 "Complete onboarding first". Colocated tests cover both branches plus scoping.
  - Verified live against the dev server: onboarded student → `{ data: [] }` (nothing published yet), aspirant → `{ data: [] }`, unauthenticated → 401, registered-but-not-onboarded student → 404 with the onboarding message.
- [x] P3-7 — `/teacher/results` + `/teacher/results/[quizId]` (Teacher results view)
  - Verified 2026-09-17: colocated tests 14/14 (`pnpm vitest run src/app/api/teacher/results`), full suite 651/651, `pnpm lint` 0 errors, `pnpm typecheck` clean.
  - Built to close Board feedback 2026-09-17 ("Staff Section: clicking the lower section options yields errors"): the teacher nav's last item, `Results` → `/teacher/results`, had no page behind it, so every teacher who tapped it got the 404 shell. The screen was specced in `.agents/design/screens-teacher.md` but never built — fixed by building it rather than dropping the nav item.
  - API: `GET /api/teacher/results` (the caller's quizzes with ≥1 submitted attempt + released/held tallies; tallied as flat rows counted in JS, same approach as the published-quiz counts on `/api/admin/teachers`) and `GET /api/teacher/results/[quizId]` (stats + one row per person who sat it). Both `requireAuth(["admin","teacher"])` + `ownershipScope`, so teachers see only their own quizzes and admins bypass ownership. Colocated tests (14): 401, 403, 400 bad id, 404 missing, 404 another teacher's quiz, admin access, held-score suppression, null-average-before-release, null score tolerated.
  - **Held-score rule (Board decision 2026-09-17, resolving spec-vs-`DESIGN.md` conflict):** the spec wireframe showed a held attempt's score next to a `Held` pill; `DESIGN.md` §4 forbids sending a held raw score to a non-admin client. `DESIGN.md` won — a teacher sees *that* an attempt is pending, never its mark. Enforced in the query itself: the held-attempts select doesn't project `score`, so an unreleased mark is never read out of the DB. Consequence: `avgScore` / `passRate` are over released attempts only and are `null` (rendered "—") until something is released; the `Attempts` stat is a count, not a score, so a teacher can still see responses exist.
  - FLAGGED (AGENTS.md §6): `screens-teacher.md` says a quiz owned by another teacher answers **403**; this returns **404 "Quiz not found"**, matching the existing convention in `/api/teacher/quizzes/[id]` so the route doesn't confirm another teacher's quiz exists. Tighten only if the Board wants the distinction exposed.
  - UI: shared `components/teaching/results-view.tsx` + `results-detail-view.tsx` (`basePath` prop, matching the quizzes/builder views so a future admin-shell twin is additive). Per-person rows render as a list, not a table — the spec's own wireframe is `LIST ROW` format and a 4-column table is wrong on phones. Loading/error+Retry/empty/held-note states all handled; pills carry words, not colour alone.

## Phase 4 — Quiz-taking, grading, attempts
- [x] P4-1 — Grading logic + unit tests (both types, multi-blank)
  - `lib/scoring/grade-attempt.ts`: pure grader — options (single-select, exactly-one-correct enforced; data violations never award a point) and fill-in-the-gap (trimmed/lowercased exact match, `case_sensitive` ignored, all blanks required, no partial credit). Score = correct/total × 100 rounded to 2 dp. 13 tests covering both types, multi-blank, unanswered, fractional rounding, empty quiz.
- [x] P4-2 — `POST /api/quizzes/[id]/attempt`
  - Auth (student+aspirant) → published-only (else 404) → role branch: aspirant needs a JAMB quiz (403 otherwise), student passes `studentCanAccessQuiz` scope check (403 "not available to you") → single-attempt guard 409 → grades only attached questions via `gradeAttempt`, stores attempt + per-blank answer rows, upserts best score (never lowered). Response NEVER contains the score: `{ attemptId, scoreStatus: "held", message }` per DESIGN §4 held rule.
  - **Schema delta:** added nullable `attempt_answers.blank_index` (integer). The original `.sql` has only one `text_answer` column per answer row, which cannot store multi-blank FIG answers; `blank_index` identifies which blank each row records. Documented here as the second intentional delta after `released_at`. Migration `drizzle/0002_blushing_zaladane.sql` generated and applied to the dev DB.
  - New helpers: `lib/validation/attempts.ts` (submit schema), `lib/quizzes/access.ts` (`studentCanAccessQuiz`: level + active semester + dept/faculty/general/interfaculty visibility).
  - 11 colocated tests: 401/403×3/422 w/ details/404/409/held-shape happy paths. 369 tests green. Live e2e verified below in P4-3 note context.
- [x] P4-3 — `/quizzes/[id]/attempt` page (timer, lose-focus, reshuffle)
  - GET starts or resumes a server-timed open attempt, returns safe question content only, and deterministically reshuffles questions for multiple-attempt quizzes using the attempt ID. POST finalizes the open attempt, enforces the timer and Course Quiz Saturday-Sunday window, grades attached answers, stores per-blank answers, and keeps the score held. Atomic `submitted_at IS NULL` finalization prevents concurrent double submission.
  - Page is mobile-first and one-question-at-a-time with options/fill-in-gap answers, server-derived countdown, last-minute warning, ignore/warn/auto-submit lose-focus behavior, confirmation dialog, retry/error/expired states, and no numeric score leakage. Uses TanStack Query and `apiFetch`.
  - Verified with 375 passing Vitest tests, `pnpm lint`, `pnpm typecheck`, `git diff --check`, and live unauthenticated API/browser checks: `/api/quizzes/1/attempt` returns 401 and `/quizzes/1/attempt` redirects to `/login`. Authenticated live attempt flow requires a seeded eligible student/aspirant account and matching published quiz data.
- [x] P4-4 — `/history` page (held-vs-released verified via direct API test)
  - `GET /api/me/attempts` returns submitted attempts with role-specific Course/JAMB filters and visible best scores. Held Course Quiz rows omit both `score` and `bestScore` at the API boundary; released Course and Topic Quiz rows include them.
  - Shared mobile-first page uses TanStack Query and `apiFetch`, with quiz-type and Course/JAMB filters, loading/empty/error states, attempt dates, score-pending labels, released percentages, and best scores.
  - Verified with 380 passing Vitest tests, `pnpm lint`, `pnpm typecheck`, `git diff --check`, a direct held-score omission test, live unauthenticated API 401, and `/history` redirect to `/login`. Authenticated rendering requires seeded eligible attempt data.

## Phase 5 — Score release, CGPA / Post-UTME, leaderboard
- [x] P5-1 — `/admin/scores/release` (per-quiz + bulk-by-week)
  - `GET /api/admin/scores/held?week=` groups held (submitted, unreleased) attempts per quiz with course code / JAMB subject labels; `POST /api/admin/scores/release` accepts `{quizId}` or `{weekStart}`, sets `released_at = now()` on matching held attempts, then synchronously recomputes CGPA and Post-UTME for every affected `(user, week)` — the response reports released count plus per-week `cgpaUsers` / `postUtmeUsers` so the caller can confirm both happened.
  - Mobile-first page (`src/app/(admin)/admin/scores/release/page.tsx`) with week select, per-quiz rows ("CODE — Course Quiz | N attempts held | Release this quiz"), primary bulk-release button for the selected week, loading/empty/error/releasing states, a "Recently released" sub-list, and TanStack Query + `apiFetch`.
  - Recompute logic in `src/lib/scoring/apply-release.ts`: a best_score counts only when that user has a released attempt for the quiz; visibility is not re-checked because best_scores only exist for quizzes already access-checked at attempt time. Route-test helper `stubInsert` extended to cover `.onConflictDoUpdate()` upserts.
  - Verified with 392 passing Vitest tests (incl. colocated route tests: 401/403/404/422/happy paths), `pnpm lint`, and `pnpm typecheck`.
- [x] P5-2 — CGPA computation + tests
  - `src/lib/scoring/cgpa.ts`: unweighted mean of a user's eligible best scores, rounded to 2 decimals (`cgpa_records` NUMERIC(4,2)); unit-tested for means, rounding, numeric-string DB values, per-user isolation, and empty input.
- [x] P5-3 — Post-UTME computation + conversion (✅ formula confirmed 2026-08-25)
  - `src/lib/scoring/post-utme.ts`: mean raw score plus `convertToPostUtmeScale()`. Board-confirmed: the aggregate is out of 100 and best_score is already a percentage (which for the 50-question quiz equals correct × 2), so the conversion is the identity — kept as a function so a future scale change touches one place.
  - `post_utme_scores.converted_score_50` widened to `numeric(5,2)` in migration `drizzle/0003_chemical_deadpool.sql` so a perfect 100 fits (numeric(4,2) capped at 99.99); column name kept for data continuity. Migration generated but **not yet applied** to the dev DB.
- [x] P5-4 — Student `/dashboard`
  - New `GET /api/me` route: user + role, active semester, student profile (faculty/department/level + latest released CGPA or null — never a fake 0.00 — and quizzes-taken count) or aspirant profile (aspiration department + latest Post-UTME); colocated route test covers 401, student/aspirant happy paths, no-CGPA-yet, un-onboarded student, admin.
  - `src/app/(student-aspirant)/dashboard/page.tsx`: TanStack Query over `/me`, `/quizzes`, `/me/attempts`; stat cards (CGPA "—" when nothing released, quizzes taken), registered-as block, Harmattan/Rain active/inactive pills, Topic Quiz list ("practice, doesn't count") and Course Quiz list with Open links; course quizzes whose latest attempt has no score render a non-link "Score pending" pill (held-score rule enforced via API shape, not UI trust). Loading/error/empty states per spec; aspirant track shows a neutral placeholder until P5-5.
  - Verified with 445 passing Vitest tests, `pnpm lint`, `pnpm typecheck`.
- [x] P5-5 — Aspirant `/dashboard`
  - `GET /api/me` aspirant profile extended with `quizzesTaken` (best_scores count); route test updated.
  - Aspirant branch of the dashboard page: Post-UTME stat card (converted score `/100`, "—" when nothing released — same held rule as Student CGPA), quizzes-taken card, registered-as block (JAMB reg number · name · aspiring department), JAMB-subject quiz list (subjectName labels) with Open pills. No semester indicator (aspirants sit outside the semester structure per DESIGN.md §3).
- [x] P5-6 — `/admin/leaderboard` (separate Student/Aspirant rankings)
  - New `GET /api/admin/leaderboard?track=student|aspirant&week=` (admin-only): student track reads cgpa_records ranked by CGPA desc, aspirant track post_utme_scores by converted score desc; week defaults to most recent released week; response carries deduped released `weeks` list for the picker; tracks never merge (DESIGN.md §5). Colocated route test: 401/403/422 ×2, both happy paths, explicit-week, empty.
  - `src/app/(admin)/admin/leaderboard/page.tsx`: Student/Aspirant tabs, week select defaulting to most recent released week, ranked table (Rank | Name | CGPA or Post-UTME /100), loading/empty/error/retry states, TanStack Query + `apiFetch`.
- **P5 live-verify fixes (2…14096 tokens truncated…baseline adoption if needed, migrate0016, set
  CRON_SECRET and deploy. No production DB writes or merges were performed.

### P20/P21 follow-up (2026-11-28)

- [x] Limit new authoring to Options, Fill in the gap and True / False; retain historical data and reject new unsupported types server-side.
- [x] Repair MathLive menu configuration after mount; real browser confirms the interactive field opens. Regression mock now enforces mount ordering.
- [x] Real isolated PostgreSQL exposed raw Date SQL bindings; ISO cutoffs repair weekly generation/readiness. Synthetic data confirms current-week generation, historical fallback and missing-question flags.
- Desktop list/editor/student preview captured. P20-6 remains open for mobile geometry and complete keyboard interaction sign-off.

- Follow-up validation: 112 tests across 9 affected-section files pass; typecheck, scoped lint and production build pass. No production writes or merge.

- [x] P20 editor follow-up: nine-action toolbar, fx panel defaults to Maths without implicit insertion, and compact inline option rows. Desktop browser verified panel defaults and editable answer rows. Mobile visual verification remains open.

## Phase 18 — Unified academic structure workspace

- [x] P18-1–4 — Approved Structure Studio integrated into `/admin/structure`, with
  themed browser/details, global search, session and URL state, mobile controls,
  contextual sheets and safe batch operations. All 1,262 tests and the production
  build pass. Lint has no errors (one existing auth-client warning); typecheck passes.
- No migrations or direct database writes are needed. Live signed-in visual review
  remains a deployment check; component tests do not substitute for that review.


## PR14–16 integration (2026-11-29)

Unified admin Structure navigation replaces the chevron and separate Topics link. Conflicts preserve the newer Quiz Studio controls, topic defaults, flexible counts and weekly generation guards. Updated the builder integration test for the supported Options choice. Full integrated suite: 1,418 tests pass across 133 files.

## P22 — Mobile structure and formula navigation

- [x] Separate fixed Structure search/filter header from the faded scrolling list. Replace ambiguous reminders with Incomplete setup, explanatory text, selected tabs and a lower safe-area-aware mobile toolbar.
- [x] Use one-row formula subject tabs with an underline, a visible fx active state and an associated panel; remove duplicate footer shortcuts while preserving Symbols insertion.
- [x] Remove fieldset intrinsic minimum-width overflow and bound quiz section tab scrolling on narrow screens. Browser geometry reviewed at 338 and 451 CSS px using browser zoom.

## P23 — Create a topic during quiz setup

- [x] Add + New Topic to the course-scoped topic dropdown, including empty courses. Inline title/create/cancel form uses shared validation and existing authenticated topic endpoint; automatically select the created topic without losing quiz fields. Preserve new selections across list refresh and retain input on errors.
- Verification: 26 focused component/endpoint tests pass; no schema changes or direct database writes.

## P24 - Nested equation templates

- [x] Route template actions into the active equation, retain caret and selection,
  and verify nested expressions through builder, save/reload and preview.

- Verification: 31 focused editor/node-view/rendering tests, TypeScript, scoped ESLint
  and production build pass. Browser: integral → power and integral → fraction →
  square root remain single equations; nested slots, save/reload and student preview
  verified against a disposable local database. Fullscreen and 340/454 CSS px
  layouts reviewed. Existing MathLive and portable LaTeX storage retained.
