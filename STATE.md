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
- **P5 live-verify fixes (2026-08-25):**
  - `cgpa_records.cgpa_value` widened numeric(4,2) → numeric(5,2) in schema + migration `drizzle/0004_chilly_susan_delgado.sql` — a perfect 100.00 overflowed the old column and crashed release recompute. Migration 0003 (converted_score_50 widen) **and** 0004 now applied to the dev DB via `pnpm db:migrate`.
  - Fixed pre-existing bug in `GET /api/quizzes` student branch: visibility conditions were AND-ed together (`general AND department-match…`) so the list was always empty; they are now OR-ed via `or(...accessConds)`. Colocated endpoint test (`src/app/api/quizzes/route.test.ts`) covers both branches incl. student scoping — earlier "no colocated test" flag is resolved.
  - Live-verified in browser on dev DB: Student dashboard shows released CGPA ("100", week-labeled), registered-as block, semester pills, Topic/Course sections with Open link for released quiz; Aspirant dashboard shows Post-UTME "—", JAMB reg + aspiring-department block, empty-state quiz list (no semester pills); Admin leaderboard shows Student ranking (#1 / 100 / week of 2026-08-22) after exercising submit → held → release flow end-to-end, and correct empty states per track when nothing is released.

> **P5-3 note:** `converted_score_50 = round(raw / 2)` is a placeholder pending explicit Board confirmation (`DESIGN.md` §5, `AGENTS.md` §6). Don't check this box as "fully done" without also flagging it back to the Board — code-complete and product-confirmed are different things here.

## Phase 6 — Content / resources
- [x] P6-1 — Supabase Storage bucket + folder-path helper
  - `src/lib/storage/content-paths.ts`: pure §6 path builders (`resources/{faculty}/{department}/{level}/{semester}/{course}` / `resources/jamb/{subject}`, slugified segments) + unit tests.
  - `src/lib/storage/supabase-storage.ts`: server-only Storage client over REST/fetch (no SDK dep), service-role key, **private** `resources` bucket (per DESIGN.md §11 "app-scoped access only" principle, confirmed by Board 2026-08-25); downloads go through 10-minute signed URLs generated at read time, never public links.
- [x] P6-2 — `/admin/content` upload/post flow
  - `POST /api/admin/content` (multipart for PDF → Storage at §6 path → `content_items`; JSON for article → body stored inline in `body_or_file_url` per DESIGN.md §6 dual-use column rule). Scope XOR enforced via Zod `superRefine` mirroring `content_items_track_check`; PDF validated at route boundary (type + 20 MB cap — size chosen 2026-08-25, spec gave no number). `GET` list w/ labels, `DELETE [id]` removes the Storage object too. Colocated tests (20).
  - Page: type Tabs, title/file-picker/markdown body, Students-by-course vs Aspirants-by-subject scope Selects fed by the read-only structure endpoints, in-button uploading state, existing-content list with AlertDialog delete confirm. shadcn `textarea` installed.
  - `apiFetch` extended: skips the default JSON Content-Type for FormData bodies so multipart boundaries work.
- [x] P6-3 — `/resources` (Student + Aspirant versions)
  - `GET /api/resources`: student branch mirrors `/api/quizzes` scoping exactly (profile 404, level + active semester via shared resolver, OR-ed dept/faculty/general/interfaculty visibility, optional `?courseId=`); aspirant branch lists JAMB-subject items (optional `?jambSubjectId=`). PDF rows carry a fresh signed URL (`fileUrl`) and never the raw object path; articles carry their markdown `body`. Colocated tests (7).
  - Shared mobile-first page: course filter (students) / subject filter (aspirants), Download opens the signed URL in a new tab ("File unavailable" fallback if signing failed), articles expand inline via `<details>`, loading skeleton/empty/error-retry states, TanStack Query + `apiFetch`.
  - FLAGGED (AGENTS.md §6): DESIGN.md §6 doesn't say what fills the faculty/department path segments for **general/interfaculty** courses (they have neither row); the storage path uses the course's `scope_type` as a stand-in. Cosmetic unless paths are ever surfaced to users — tighten if the Board cares.
  - Live-verified end-to-end in browser on dev DB (2026-08-25): unauth 401s on both endpoints, admin publish (article + multipart PDF) → list → delete via UI, student scoping (rain-semester TST101 visible, harmattan MAT101 hidden, dept-2 empty), aspirant empty state + subject filter mode, and the full PDF path (multipart upload → Storage object `resources/department/mathematics/100/rain/tst-101/test-e2e.pdf` → signed URL download 200). Two storage-client bugs found & fixed during verification: Storage REST calls now send both `Authorization: Bearer` **and** `apikey` headers (new-style `sb_secret_` keys are rejected with "Invalid Compact JWS" without the apikey header), and `createResourceSignedUrl` prefixes Supabase's relative `signedURL` with `{url}/storage/v1` (the raw value has neither host nor prefix).

- [x] P6-4 — Video links: Teacher submission + `/resources` playback
  - **Applied and verified 2026-09-17.** `contentTypeEnum` gained `'video'`; `drizzle/0006_chemical_captain_midlands.sql` (`ALTER TYPE "public"."content_type" ADD VALUE 'video';`) was generated with `pnpm db:generate` and applied to the dev DB with `pnpm db:migrate`, and the enum was read back from `pg_enum` as `pdf, article, video` — so the feature is live, not inert. Note for the next person: the **first** `db:migrate` run exited 1 with no error text captured; the immediate re-run reported `migrations applied successfully!` and the read-back confirms the value landed. Unknown what the first run tripped on — if it recurs, capture stderr (`pnpm db:migrate 2>&1`).
  - Gate: colocated tests 26 across the two teacher endpoints plus 23 for the parser, full suite 651/651, `pnpm lint` 0 errors, `pnpm typecheck` clean.
  - **Board feedback closed (2026-09-17):** "Resource Links: along with PDFs and articles, we need to add video links… post videos to a Telegram group serving both JAMB and 100-level students… hard to organize." Hosting clarified to Google Drive.
  - **Rule amendment, not a rule break.** `AGENTS.md` §3 and `DESIGN.md` §6/decision-4 previously said `content_items` is Admin-only, full stop. The reading adopted: a **link is not an upload** — no file, no Storage object, no `resources/{faculty}/…` path — so Teachers submitting video *links* honours the decision as written while `pdf`/`article` uploads stay Admin-only. Both docs amended with that reasoning rather than silently deviating.
  - API: `POST/GET /api/teacher/resources` and `PATCH/DELETE /api/teacher/resources/[id]` — `requireAuth(["admin","teacher"])` + `ownershipScope` (teacher sees/edits only their own `uploadedBy`; admin bypasses). The create schema hard-codes `type: 'video'`, so a Teacher cannot reach `pdf`/`article` through this endpoint — asserted by a test. `POST /api/admin/content` gained a third track so Admin can post links too. Colocated tests for both teacher endpoints (26), plus a `lib/content/video-link.test.ts` (23).
  - **Held-over decision resolved by the Board:** links go live on save, no approval queue (consistent with §3's "Teachers publish directly"); Admin can delete. Re-scoping is not offered — PATCH takes title + URL only, since a partial scope update would need the course-XOR-subject rule re-checked.
  - **Google Drive specifics handled in `lib/content/video-link.ts`** (pure, unit-tested): `/view` share links are rewritten to `/preview` because Google refuses to frame `/view` — embedding the pasted URL gives a *blank box that looks loaded*, the most likely false "it's broken" report. Also normalises `/open?id=`, `drive.usercontent.google.com`, YouTube (watch/youtu.be/shorts/embed) and Telegram; Drive folders and Telegram posts return `embedUrl: null` (nothing to frame) and fall back to a link. Rejects non-http(s) schemes, so `javascript:`/`data:` URLs can't be stored and rendered as an href.
  - **Semester exemption:** `/api/resources` filtered student resources on `courses.semester = activeSemester`; `video` rows now bypass that OR-ed, so a recorded lecture survives the Harmattan→Rain rollover while PDFs/articles still expire. FLAGGED (AGENTS.md §6): **this is not unit-tested** — it is a SQL-level condition and the shared route-test stub ignores `where()` arguments, so a test would pass vacuously and prove nothing. Needs live verification against the dev DB (submit a video in Harmattan, switch the semester to Rain, confirm the video persists and a PDF does not).
  - UI: `/teacher/resources` (new `components/teaching/video-links-view.tsx`, shared-component pattern with `basePath`-style reuse in mind) + a "Videos" nav item; `/admin/content` gained a "Video link" tab; `/resources` renders a video row as provider badge + lazy-mounted inline player + "Watch" outbound link. The player iframe mounts only on tap — an always-on iframe per row would burn mobile data on page load.
  - TODO(needs-board-decision): teacher nav now has **six** items in the mobile bottom bar; six is past the usual five-item ceiling for thumb reach. Consider moving Videos (or Results) behind the dashboard, or a "More" sheet.
  - TODO(board-confirm): Drive rate-limits and quota-caps hotlinked video. It is a stopgap for a two-cohort audience, not a CDN — if video becomes core to study, the Board should price real hosting (or a YouTube channel) before students depend on it.

## Phase 7 — Semester automation
- [x] P7-1 — Static 2025/26 session calendar config
  - `lib/semester/calendar.ts`: `SESSION_CALENDAR` (Harmattan Oct 20 → Feb 6, Rain Feb 23 → Jul 3) + pure `resolveSemesterForDate()` with both gap fallbacks (pre-session → Harmattan, inter-gap → just-ended semester, post-session → Rain). Was built during P3-6; verified this pass.
- [x] P7-2 — `getActiveSemester()` resolver + tests (incl. gap-fallback)
  - `lib/semester/index.ts`: reads the single `semester_settings` row, returns `manualOverride` only in manual mode, else date resolution. Unit-tested for override precedence, stale-override-in-auto, missing-row fallback, and all gap-fallback cases. Built during P3-6; verified this pass.
- [x] P7-3 — `/admin/settings/semester` auto/manual toggle
  - `GET/PATCH /api/admin/settings/semester` (admin-only): GET returns the row or the `{ mode: "auto", manualOverride: null }` default pre-first-write; PATCH upserts row id=1 via `onConflictDoUpdate`, stamps `updatedBy` from the session, and clears any stored override when saving auto so a stale override never implies it's in force. `semesterSettingsUpdateSchema` (`lib/validation/semester-settings.ts`): `.strict()`, manual mode requires an explicit override via `superRefine`.
  - Page: Mode select (Auto calendar-driven / Manual override), override Select shown only in manual mode, live explainer of what drives the active semester, last-updated stamp, loading/saving/error/retry states, TanStack Query + `apiFetch`. Form values stay server-authoritative until edited (no effect-driven mirroring — `react-hooks/set-state-in-effect` forbids it); edits reset on successful save.
  - Colocated route tests (12): GET row/default, PATCH upsert both modes, auto-clears-override asserted on the written values, 422 manual-without-override, 422 unknown mode / extra field, 401, 403.
- [x] P7-4 — Audit pass: every active-semester filter uses the shared resolver
  - Grep-audited: `getActiveSemester()` is called by every semester-scoped path (`/api/quizzes`, `/api/resources`, `/api/me`, `/api/admin/content`, `lib/quizzes/access.ts`). No file outside `lib/semester/` references `SESSION_CALENDAR` or `resolveSemesterForDate`; remaining `new Date()` uses are timestamping (`startedAt`/`submittedAt`/`releasedAt`) or the injectable `now` param of the quiz week-window helper — none derive the active semester inline. Audit clean, no fixes needed.

## Phase 8 — Polish, admin directories, deploy
- [x] P8-1 — `/admin/students`, `/admin/aspirants` directories
  - APIs: `GET /api/admin/users/students` (search ilike name/identifier, faculty/department/level filters, latest CGPA per student from `cgpaRecords` last-week-per-user), `GET /api/admin/users/students/[id]` (profile + CGPA history + attempt history with Released/Held status — Admin is allowed to see held scores; the held-score rule binds Student/Aspirant clients only), `GET /api/admin/users/aspirants` (+latest Post-UTME converted /50), `GET /api/admin/users/aspirants/[id]`. All admin-only via `requireAuth`, Zod query validation (`lib/validation/users.ts`), paginated.
  - Colocated route tests: 30 across the four routes + dashboard (happy paths incl. pagination slicing and null-history cases, no-second-select-on-empty, 422 invalid query/pagination/id, 404, 401, 403).
  - Pages: `/admin/students` (search + Faculty/Department/Level selects, departments client-filtered by chosen faculty), `/admin/aspirants` (search only), plus `[id]` drill-downs showing stat cards, weekly histories, and attempt tables. Loading skeletons (`aria-busy`), error + Retry (`role=alert`), empty states with clear-filters actions on every page.
- [x] P8-2 — `/admin` dashboard
  - `GET /api/admin/dashboard` returns `{ counts: { students, aspirants, teachers }, pendingReleases }`; pendingReleases = submitted attempts with `releasedAt IS NULL`.
  - Page replaces the placeholder: clickable stat cards → directories/teachers, pending-releases card with count pill + "Review releases" → `/admin/scores/release`, quick actions (Upload PDF/Article → content, Manage Teachers).
- [x] P8-3 — Empty/loading/error states across all pages
  - Audited every client page using TanStack Query (23 files): all have loading (`isPending` skeletons), error (`isError` + retry or inline alert), and empty-state handling where a list can be empty. Form-style pages (onboarding, semester settings) intentionally have no list-empty state.
- [x] P8-4 — Accessibility pass
  - New pages: every input/select paired via `Label htmlFor`; ≥44px (`min-h-11`) touch targets; focus-visible rings on interactive cards/links; `aria-busy` loading regions, `role=alert` errors, `role=status` warnings, `aria-live=polite` quiz timer; lists use `role=list` / table semantics with `aria-label`s; pagination `<nav aria-label>`.
  - Quiz flow re-checked: native radio inputs inside labels (keyboard-navigable), fill-in-blank inputs have `aria-label` per blank, submit confirm dialog via shadcn AlertDialog (focus-trapped).
- [ ] P8-5 — Vercel production deploy (needs user involvement: Vercel project + env vars)
  - **The deploy does not run migrations.** Vercel builds the app; it never touches the database. `pnpm db:migrate` is a manual step against whatever the connection string points at. A deploy whose code expects a column the database lacks fails at query time, not at build time — a green build proves nothing about schema state.
  - **Open risk at 2026-11-11: `0009_fast_white_queen.sql` has not been applied to the production database** (no record of it being applied anywhere; the repo only records dev applications of 0003/0004/0006). Production serves `main`, which is 9 commits behind `ariori-dev-sync` and therefore predates the code that selects `matric_number`/`jamb_reg_number` — that is the *only* reason login still works there. When `main` takes the P10 merge and redeploys, every login and signup 500s until the two columns exist. Apply `0009` before, or in the same window as, that merge.
  - Pre-flight before applying: read `count(*)` from `drizzle.__drizzle_migrations`. If `0009` is already listed, stop. If the table exists and stops at `0008`, `pnpm db:migrate` is the correct route. If the table does not exist at all, `db:migrate` would replay `0000`–`0008` and fail on "relation already exists" — in that case run `0009`'s four statements directly (2 `ADD COLUMN`, 2 `ADD CONSTRAINT`; additive, no data loss, but not re-runnable — a second run errors on "already exists").
- [ ] P8-6 — Replace placeholder logo (not launch-blocking)

## Phase 9 — Admin-controlled Course Quiz availability
- [x] P9-1 — Admin can override the weekly Course Quiz window per quiz (Board request 2026-09-28)
  - **Decision change:** DESIGN.md decision #6 was "Fixed: opens Saturday 00:00, closes Sunday 23:59". It is now a *default* that an Admin can override per quiz. Amended the decision row, the §4 cadence row, the §11 API map, and the §13 changelog.
  - Schema: `quizzes.opens_at` + `quizzes.closes_at`, both nullable timestamps, plus a `quizzes_window_check` CHECK (`closes_at > opens_at` when both set). Migration `0008_handy_marvel_apes.sql` — additive only, no drops/renames. `quizzes` already had RLS + deny-all, so no new policy.
  - Resolver: `lib/quizzes/window.ts` — new `resolveCourseQuizWindow(weekStart, override)` returns the effective instants (override wins per-side, falls back to Sat 00:00 → Mon 00:00 WAT). `isCourseQuizWindowOpen` takes an optional 4th `override` arg, so the existing 3-arg call signature and tests are unchanged.
  - API: `PATCH /api/admin/quizzes/[id]/window`, body `{ opensAt, closesAt }` (both nullable; both null = clear the override). Admin-only via `requireAuth(request, ["admin"])`. 422 with `error.details` when close ≤ open, 404 unknown quiz, 409 on a Topic Quiz ("Only Course Quizzes have an availability window"). Colocated `route.test.ts`: 10 cases.
  - Enforcement: all three window checks in `api/quizzes/[id]/attempt/route.ts` now pass the override (`:232` stale-attempt auto-submit, `:252` block starting an attempt, `:481` block submitting). The 409 message distinguishes an admin-set window from the default so students aren't told "Saturday-Sunday" when it isn't.
  - UI: `components/admin/quiz-availability-panel.tsx`, rendered from the shared `QuizBuilderView` **only** when `basePath.startsWith("/admin")` and the quiz is a Course Quiz — Teachers never see it. Two `datetime-local` inputs (opens/closes), Save + "Reset to default", all times shown and parsed in `Africa/Lagos` explicitly so a Nigerian admin isn't shown their device timezone instead of WAT. TanStack Query mutation + `apiFetch`; local edit state held separately so there's no effect-driven mirroring.
  - Tests: `lib/quizzes/window.test.ts` +8 cases (early open, default close retained, early close, extension past Monday, clearing, degenerate close≤open, topic-quiz immunity, `resolveCourseQuizWindow` defaults). Full suite 723 passed / 61 files.
  - Spec gap closed (2026-11-19): `.agents/design/screens-admin.md` now carries an
    `/admin/quizzes` entry (list, create sheet, builder pointer) plus a shared-authoring
    note covering `/admin/topics` and `/admin/questions`, which reuse the teacher views
    for the same reason. The panel follows the existing page's token vocabulary
    (`border-line`/`bg-panel`/`text-ink`/`bg-brand`) rather than inventing a new admin
    pattern.

---

## Phase 10 — Dual Student identifiers
- [x] P10-1 — Students can sign up with a Matric Number **or** a JAMB Registration Number, and attach the other later (Board decision 2026-11-10)
  - **Decision change:** DESIGN.md decision #3 now says a Student may register with either identifier and add the missing one from `/account/identifiers`; login matches all three columns. Aspirants stay JAMB-only. Also replaced the two-shape JAMB rule (8+2 *or* 12+2) with a single 12-digit-year + 2-letter shape — the 10-character form is rejected everywhere now, aspirants included.
  - Schema: `users.matric_number` + `users.jamb_reg_number`, both `VARCHAR(50) NULL UNIQUE`, aliases for login next to the existing `NOT NULL UNIQUE` `users.identifier` (the signup value, unchanged). Migration `0009_fast_white_queen.sql` — additive only (2 `ADD COLUMN`, 2 unique constraints). `users` already had RLS + deny-all, so no new policy. **No backfill** — existing rows keep `identifier` only and can add their other value from the account page.
  - Validation: `lib/validation/identifiers.ts` — `jambRegNumberSchema` narrowed to `^\d{12}[A-Z]{2}$`; `identifierTypeFor()` unchanged and remains the only place that decides which format an input is. `registerSchema` uses it for Students (either) and `jambRegNumberSchema` for Aspirants. New `addIdentifierSchema` with a `superRefine` that rejects anything matching neither format.
  - API: `POST /api/auth/register` mirrors the entered value into its column and 409s on any unique violation. `POST /api/auth/login` matches `identifier OR matric_number OR jamb_reg_number`, preferring the `identifier` hit on a tie. New `PATCH /api/me` (student-only): fills whichever column is empty; 409 on a value already on the account, 409 on a type already set, 409 on a value another account holds, 404 unknown user. Adding is one-way — no edit, no removal.
  - UI: `/account/identifiers` (`AuthCard`, TanStack Query) shows both values with a form for only the missing one; linked as **Login details** in the student user menu, role-gated because that menu also renders in the teacher shell. Register form's identifier label/hint now describes both formats for Students.
  - Tests: new `api/auth/register/route.test.ts` (429/422×3/201×3/409), new `api/auth/login/route.test.ts` (429 with `Retry-After`, 422, 401×3, 200×2, plus a column-walking assertion that the WHERE clause touches all three alias columns), `api/me/route.test.ts` +10 PATCH cases, `identifiers.test.ts` rewritten for the single JAMB shape. Full suite 748 passed / 63 files (was 723/61).
  - Left alone deliberately: `src/scripts/flush-dev.ts` still lists `12345678AB` — that list keys into rows that already exist in dev, it doesn't create identifiers, and login doesn't format-validate, so an old dev account stays reachable. Rewriting it would only break the "all keepers present" guard.
  - Spec gap closed: `.agents/design/screens-auth.md` now has entries for both `/account/password` (written from the existing P2-7 page, so it documents shipped behavior rather than new decisions) and `/account/identifiers` (this task).
  - Case handling (follow-up, 2026-11-11): uppercase letters are part of the format, but typing lowercase must never be the reason a student is rejected. Both `identifiers.ts` schemas now `.trim().toUpperCase()` **before** the regex and return the normalised value; `registerSchema` / `addIdentifierSchema` upper-case `identifier` so the route writes the uppercase form; register, sign-in and `/account/identifiers` convert as the user types. Sign-in compares `upper(column) = upper(input)` on all three columns (and in the tie-break `case when`) rather than only upper-casing the input, because a seeded/hand-set `BOOTSTRAP_ADMIN_IDENTIFIER` never went through these schemas — the cost is that one lookup can't use the unique index, acceptable at this table size and already rate-limited per identifier. Tests extended: lowercase in / uppercase stored on register and `PATCH /api/me`, lowercase login normalisation, lowercase `identifierTypeFor`. Full suite 752 passed / 63 files.

---

## Phase 11 — Withdrawn database keep-alive

- P11-1 — Withdrawn by the Board on 2026-11-13. Removed the unauthenticated database
  probe route and its endpoint tests. `vercel.json` and its cron configuration were
  already absent from this checkout. No external uptime-monitor configuration is
  managed by this repository.

---

## Phase 12 — Quiz authoring rebuild (details, settings panel, question builder)

Rebuilds the Teacher/Admin quiz-authoring surface to the QuizBoot reference. The Phase 12 continuation in PLAN.md authorizes this work independently of deployment and logo tasks.

Scope decisions taken before any code:
- Shipping types are True/False, Multiple choice, Fill in the gap, Passage and manually graded Essay. The current explicit request supersedes the earlier deferral of essays and quiz images. Cover/inline images use private Supabase Storage through authenticated quiz endpoints; this does not widen resource PDF/article upload permissions.
- Signed-in-only access remains. Omit Public/Private controls; the existing visibility column is retained for compatibility and does not widen access.
- Scores use configured marks. Gaps remain trimmed, case-insensitive exact match, all-or-nothing. Wrong objective answers lose the question's full marks when deductions are enabled; unanswered questions earn zero, essays receive no automatic deductions, and final percentages are floored at zero. Admin release remains required after grading is complete.
- Excluded: Audio Response, paid/challenge/prize quizzes, premium badges, likes, comments, sharing, leaderboard additions, 50:50, auto-answer, extra time, result images/quotes, "Teleport Questions", AI-provider connect banners and spreadsheet import.
- Teacher-owned scheduling **replaces** the `weekStart`-derived Course Quiz window that P9-1 let an Admin override. It writes the same `opens_at`/`closes_at` columns, so the resolver and the P9 panel keep working; the DESIGN.md §8 note about the derivation being a default now needs a teacher-owned-window sentence.

- [x] P12-1 — Pure helpers for marks, duration and settings validation
  - `lib/quizzes/marks.ts`: `distributeMarks()` hands out integers with the remainder to the **earliest** questions (10 over 3 → 4/3/3) and rejects a total below the question count rather than creating 0-mark questions the publish validator would then have to special-case. `sumMarks()` for the live total.
  - `lib/quizzes/duration.ts`: seconds are the stored unit because the duration control is three selects, so minutes alone would silently drop a value the form let someone enter. `composeDurationSeconds` / `splitDurationSeconds` / `formatDurationSeconds`.
  - `lib/validation/quiz-settings.ts`: the `questionDraftSchema`/`questionPublishSchema` two-level pattern extended to the settings panel. `focusLossPolicyFor()` maps "permit losing focus" to `warn` (not permitted) / `ignore` (permitted) and **never** `auto_submit` — a stray tab switch should cost a warning, not a submitted attempt.
  - Deviations flagged, not silently taken: `shuffleQuestions` and `shuffleOptions` are two toggles even though the reference shows one line (shuffling answers only is a different, reasonable choice); and the two "show after" controls share one `review_policy` enum because both answer the same *when* question.
  - 31 tests; `tsc --noEmit` and eslint clean.

- [x] P12-2 — Schema + migration `0010_yellow_jack_flag.sql`
  - `quizzes` gains `visibility` (`private` default, so a half-built quiz is never listed), `shuffle_questions`, `shuffle_options`, `allow_resume`, `auto_next_question`, `require_login_to_attempt`, `show_answers_after`, `show_result_after`, `show_calculator`, `deduct_marks_for_wrong`, and `time_limit_seconds`.
  - `time_limit_seconds` is **nullable** (null = untimed) because duration is optional, but `time_limit_minutes` stays `NOT NULL` and deprecated: the migration backfills every existing quiz from `minutes * 60`, so no already-timed quiz reads as untimed. The backfill is hand-added to the generated file (a data migration can't be expressed in the schema DSL — same precedent as `0001`'s `REVOKE`). **Follow-up, not done here:** dropping `NOT NULL` on `time_limit_minutes` so a genuinely untimed quiz can be saved; today every consumer still reads minutes, so loosening it means touching the attempt route's expiry maths in the same change.
  - `questions` gains `reason_rich_text` (revealed only when the quiz shows answers) and `passage_id`.
  - `quiz_questions` gains `sort_order` (drag-reorder had nothing to persist — the join table had no order column at all) and `marks` (integer; marks are whole numbers everywhere else), plus a `marks >= 0` check.
  - New `passages` table (course/xor/jamb track, matching `questions`' discipline) and `user_preferences` (`user_id, key` → `jsonb`) for "save as my defaults" — keyed so a new default never needs a migration. Both ship with RLS enabled and the deny-all `anon`/`authenticated` policy in the same migration.
  - No `question_type` enum change: True/False and Multiple choice are `options` rows, Fill in the gap is `fill_in_gap`, Passage is the new table.
  - Applied to the **dev** database only. Verified after: 8/8 quizzes carry `time_limit_seconds`, both tables and both policies present.

- [x] P12-3 — Shared Zod schemas for quiz details and questions (draft + publish), including the True/False variant and Passage sub-questions
  - `lib/validation/primitives.ts` holds the two things the new schemas share: `nullableId` (a select emits `""`, the DB needs `null`) and `RICH_TEXT_MAX_LENGTH = 20000`. The old inline `nullableId` copies in `questions.ts`/`quizzes.ts` were left alone so this change stays additive. Description/instructions ceilings rose 2000/5000 → 20000 to fit markup — a raising change never rejects a row that already saved, which is why it's safe to take now.
  - `lib/validation/quiz-details.ts` is a **single** `quizDetailsSchema`, not a draft/publish pair. The only genuinely publish-only constraints are quiz-wide (at least one question, marks ≥ 1), and those belong to the payload schema; a two-level split here would have been pattern-matching without a rule behind it. `passMark` defaults to 60 and can never be `null` because `quizzes.pass_mark` is `NOT NULL` — a cleared field fails as "at least 1%" rather than silently becoming 60. `durationSeconds` is `null | 1..MAX_QUIZ_DURATION_SECONDS`, importing the ceiling from `duration.ts` so a value the selects can display is never rejected on save.
  - `lib/validation/passages.ts` does keep the draft/publish pair: a passage saves half-written, but publish blocks empty/whitespace body text. Its local `requireSingleTrack` mirrors the `passages_track_check` DB constraint rather than trusting the UI.
  - `lib/validation/quiz-questions.ts` is the builder payload. `quizQuestionDraftSchema`/`quizQuestionPublishSchema` deliberately **omit track fields** — the quiz owns the track and the server stamps it, so a mismatched `courseId` on a card can't exist. Answer rules are delegated to `checkAnswerPayload` (now exported from `questions.ts`) instead of duplicated. `quizDraftPayloadSchema` still demands a title (`quizzes.title` is `NOT NULL`) while allowing zero or incomplete questions; `quizPublishPayloadSchema` demands ≥ 1 question and full per-question completeness, and its issue paths carry the question index so the UI can point at the offending card. `collectQuizPublishBlockers()` flattens that into `path: message` pairs for the blockers summary and returns `[]`/non-throwing on junk input.
  - `questions.ts` refactor: `optionInputSchema`/`blankInputSchema` exported, `passageId` and `reasonRichText` added, duplicated option/blank rules replaced by the single `checkAnswerPayload`.
  - **True/False got no schema variant** — the generic options rules (≥ 2 options, exactly one correct, all non-empty) already cover it, so True/False stays a UI preset. A test pins that so nobody adds a redundant branch later.
  - Deliberately not validated: `[gap]` marker count against blank count. Grading keys on `blankIndex`, matching the existing question-bank model; every stored blank must have an answer when publishing, and incomplete drafts remain saveable.
  - 90 tests across 6 files; `tsc --noEmit` and eslint clean.
- [x] P12-4 — Rich-text editor (Tiptap + KaTeX) and the `sanitizeRichText` allowlist expansion (code, blockquote, hr, highlight, sub/sup, math)
  - Shared click-to-edit/fullscreen editor with formatting, safe LaTeX/MathML, pasted-HTML sanitization and a private-image upload adapter. Reuses the existing Tiptap packages so there is one extension/renderer model. Full suite: 74 files / 904 tests passed; editor-stage typecheck and lint passed (one pre-existing client-fetch navigation warning). Image API and page wiring remain P12-7/P12-8.
- [x] P12-5 — Question builder UI: numbered collapsible cards, type-chooser modal, dnd-kit reorder with keyboard sensor, marks Apply, bulk delete/duplicate, empty state
  - Five-type chooser, rich-text cards, passage groups/sub-questions, essay badge, single-answer selection, gap answer fields and inline publish errors. Passage-aware reordering preserves child order; keyboard sensors and move buttons are available. Full suite above passed; focused builder/schema/interaction checks: 3 files / 34 tests; typecheck and lint passed. Components await P12-8 page wiring; essay persistence/manual grading await P12-7.
- [x] P12-6 — Settings panel: searchable collapsible groups, ★ pinning, per-user defaults
  - Settings metadata/search, WAT scheduling fields, fixed signed-in access, Admin-release explanation, authenticated per-user preferences GET/PUT and TanStack hooks. Defaults clear quiz-specific dates. Endpoint/scheduling/schema checks: 3 files / 24 tests passed; typecheck and lint passed (existing client-fetch warning). Page integration remains P12-8.
- [x] P12-7 — API routes for quiz details, per-question marks/order, passages and user preferences (each with the AGENTS.md §5 endpoint test)
  - Transactional builder GET/PUT, revision conflicts, per-quiz questions/passages, authenticated private-image upload/removal, teacher essay grading, weighted scoring helper, shared strict publish gate for legacy clients and grading-before-release enforcement. Generated 0011_colorful_odin.sql adds RLS-protected quiz_images, essay enum, stable image paths, revisions, nullable minutes, response text/awards and attempt snapshots. Applied to the user-confirmed development database during P12-8 on 2026-11-14. Seven affected endpoint files / 106 tests passed; weighted/schema checks 3 files / 53 tests passed; typecheck and lint passed.
- [x] P12-8 — Wire the pages (sticky save bar, Preview) and update `.agents/design/screens-teacher.md`
  - Teacher/Admin builders now load the revisioned document and wire details, covers, all five question types, marks/order, settings/defaults, sticky draft/publish actions, inline errors, blocker summary, student Preview and essay grading. New quiz creation applies the current user's saved defaults, fresh schedule dates, optional duration and a 60% pass mark. Existing Admin availability controls remain available on published Course Quizzes.
  - Student/Aspirant flow shows the introduction before Start/Resume, renders rich options, passages and manual essays, supports optional seconds-based timing, calculator and automatic next, serializes saved progress before submission, restores saved answers, and provides gated reviews immediately after submission and through History. History now omits held Topic Quiz scores, pending manual scores and hidden results. Admin release and signed-in academic scope remain enforced; no Public/Private UI.
  - Documentation: teacher and student screen specs plus DESIGN.md updated for the approved marks/manual-grading/scheduling rules. Engineering onboarding still omits only the legacy Engineering faculty; the complete Faculty of Engineering and Technology remains. Served import levels are 100L/200L. Withdrawn keep-alive route remains removed; vercel.json is absent.
  - Final gates: `pnpm test --maxWorkers=4` passed 87 files / 999 tests; `pnpm typecheck` passed; `pnpm lint` passed with the existing client-fetch navigation warning only. Heavy builder composition tests use a 15-second timeout after the five-second timeout was reproduced under local load; their behavior assertions pass.
  - Local browser verification with synthetic API fixtures (no e2e framework added): 390px mobile and 1280px desktop in both themes, no horizontal overflow, 44px visible button/input/switch targets, modal focus/Escape, saved essay/passage rendering, and held review without score. Mobile attempt actions were moved above the existing bottom navigation; shared sidebar targets were increased to 44px. Screenshots are in the temporary dos-quiz-verify directory.
  - Deployment remains P8-5. 0011 was applied only to the confirmed dev database; production needs its pending migrations before deploying this code. All explicitly excluded payment/social/premium/AI/add-on/audio/import features remain out of scope.

---

- [x] P12-9 — Complete and verify quiz functional integration
  - 2026-11-15: verified real exported route handlers with custom JWT, Drizzle and
    private Supabase Storage on the user-confirmed development database using
    `src/lib/db/verify-quiz-integration.ts --development`. Defaults/pins, lenient
    drafts, strict publish, auth/revision conflicts, all five types, passages,
    marks/order, uploads/downloads and unused cover cleanup passed. Synthetic
    records and Storage objects were removed by exact IDs after each run.
  - Attempt start/progress/resume preserved shuffle order and original start time.
    Image renewal preserved local draft/answer state and excluded explanation-only
    images. Weighted full-mark deductions, all-or-nothing gaps, manual essays,
    Admin release, Post-UTME, academic scope, seconds/math persistence, saved
    expiry submission, hidden history/results and Topic exclusion from CGPA passed.
  - Fixed slow full-quiz saves with batched persistence, rejected duplicate card
    identities, added private image-link renewal, allowed unused cover cleanup
    after publish, and bounded Storage/DB connection waits. Regression tests cover
    these changes. Full suite: 90 files / 1,020 tests passed; typecheck passed;
    lint passed with only the existing client-fetch navigation warning.
  - Actual local browser typing, LaTeX insertion, answer selection, draft save and
    publish passed through real HTTP APIs, with database assertions and cleanup.
    Both themes were checked with the site toggle after rendering settled: text
    and equations measured 17.4:1 light / 16.2:1 dark contrast, no mobile overflow.
    The earlier dim screenshot was captured during the theme transition.
  - Restored only the generated next-env.d.ts dev-path delta; final typecheck and
    diff whitespace checks passed. Production deployment remains out of scope.
  - Dev schema drift: courses.session_id is NOT NULL in the database but absent
    from schema/courses.ts and DESIGN.md. Quiz verification reads an existing
    eligible Board course; it does not invent a session or change that schema.
    TODO(needs-board-decision): reconcile academic-session schema separately.

- [x] P12-10 — Mobile-first quiz list, builder and Add Question dialog
  - Quizboot reference applied with DOS tokens: compact quiz rows, working search,
    Course/Topic/Drafts filters and pagination, and responsive New Quiz creation.
    Shared Zod filters and Drizzle list helpers preserve Teacher ownership and escape
    literal search characters. Subject/topic loading and retry states remain usable.
  - Questions/Settings/Results tabs preserve the draft payload. Questions includes
    count/marks/exact-duration summaries and compact collapsible cards; Settings holds
    details and grouped controls; Results reuses released-only performance and manual
    essay grading. Sticky save actions stay above phone navigation.
  - Reused the generated shadcn Switch with 44px clickable Labels. The shared five-type
    chooser and bank picker use phone sheets and centered larger dialogs. Chooser
    header stays fixed, choices scroll without clipped descriptions, and Essay retains
    its manual-grading badge. Teacher header links are compact below 960px to fix
    existing tablet overflow; accessible names and the current shell are retained.
  - Native Edge verification: 32 list/create/chooser/settings checks at 320/390/768/1280px
    in both actual themes passed, with screenshots inspected. No horizontal overflow,
    dialogs inside the viewport, 44px targets, focus/Escape/restoration, all five types,
    passage children, tab state, draft payloads, search/draft filters and held results
    passed using synthetic intercepted APIs without database writes.
  - `pnpm test --pool=threads --maxWorkers=4`: 100 files / 1,122 tests passed
    (500.83s total; assertions 74.37s). Final typecheck and lint passed; lint retains
    only the existing client-fetch navigation warning. No new dependencies or migration.
  - Security prerequisite committed separately as 0627fb8: restored clean tooling
    configs/secret ignores from bde784d and preserved detected auto-run artifacts in a
    temporary quarantine directory. The repository/pre-commit guard passes.
  - Create-flow pass (2026-11-19): `new-quiz-dialog.tsx` rebuilt in two numbered Quizboot
    sections — brand header, "Quiz basics" (title + quiz type) and "Scope & schedule"
    (Students/Aspirants, course or JAMB subject, topic, week), a live summary card and a
    sticky Cancel / Create footer. Phone bottom sheet, centred dialog from md up.
    Course Quiz is preselected with `weekStart` on the next Saturday; choosing Topic
    forces course scope and clears any JAMB subject so Topic + Aspirant is unreachable.
    Readiness reuses `quizCreateSchema` (the route's own schema); catalogue and topic
    failures each have a Retry. New `lib/quizzes/saturday.ts` (`nextSaturday`,
    `isSaturday`). `new-quiz-dialog.test.tsx` adds 5 interaction tests (defaults,
    Topic/JAMB prevention, arrow-key radio navigation, create payload, catalogue retry).
    Headless Chrome at 320/390/768/1280: no horizontal overflow, no targets under 44px,
    sheet/dialog inside the viewport, sticky footer visible. Full suite 109 files /
    1,191 tests, typecheck clean, repo lint clean apart from the existing
    `client-fetch.ts` navigation warning. No new dependency, no migration.

- [x] P12-11 — Complete Quizboot authoring features, authorized 2026-11-16
  - Board confirmed Multi-answer and Numeric questions, autosave, editable header
    title, per-question shuffle, limited attempts, science palettes, real result charts,
    Print/PDF and Unpublish. This supersedes earlier reference exclusions.
  - Shared schemas/data model first, then persistence/runtime/grading, UI and tests.
    Detailed progress: QUIZ-UI-TODO.md. Scores remain held until Admin release.
  - Board confirmed Unpublish: hide new access, allow started attempts to finish,
    and permanently lock attempted content. Republish restores access. No quiz versions.
  - Board confirmed exact-match gaps without alternatives, independent bank copies,
    and Admin-only score release. Spec corrections preserve DOS tokens and accessibility.
  - Completed shared active-field toolbar, inline gaps, science slots, released-data
    charts, A4 pagination and direct PDF. Generated migrations 0013/0014 applied to dev.
  - Verified: full suite 108 files / 1,186 tests; final focused grading/lifecycle,
    science/autosave/export tests; lint (one existing navigation warning) and typecheck.
    Real dev API/Storage checks passed, including exact-set/tolerance grading, limits,
    Unpublish/Republish and cleanup. Browser verified New quiz creation, focused-option
    toolbar, autosave, mouse/touch reorder, 320/390/768/1280px in both themes and an
    actual four-page PDF download. PDF is rasterized; production was not modified.

## Phase 13 — Admin student lifecycle: deactivate and hard delete

Board decision (2026-11-15): an Admin can take a Student out of the platform at any time — no
state-based blocking, no approval queue. Deactivate is the reversible default; hard delete is
permanent and lives behind a separate confirmation. Deleting a Student deletes their performance
records with them (Students author no quizzes/topics/content, so unlike Teacher deletion there is
nothing that legitimately blocks it). Held scores do not block deletion: an orphaned unreleased
attempt could never be released to anyone. Past-week leaderboard rows change after a hard delete
because rankings are computed live from `cgpa_records` — accepted, and warned about in the dialog.

- [x] P13-1 — Live account state in `requireAuth()` (existence + `is_active` in the roles query) and a guard unit test
- [x] P13-2 — `PATCH /api/admin/users/students/[id]` accepting `{ isActive }`
- [x] P13-3 — `DELETE /api/admin/users/students/[id]` transactional hard delete in FK order
- [x] P13-4 — `/admin/students` status filter + badge, Deactivate/Reactivate action, typed-identifier delete dialog
- [x] P13-5 — Endpoint tests: 401, 403, happy paths, 422 `error.details`, 404; status-filter test

## Phase 14 — Question-bank types and private images

Requested scope: question bank only, all five reference types and images working.
Progress checklist: `QUESTION-BANK-TODO.md`. Todoist sync is unavailable because
this session has no Rube/Todoist connector.

- [x] P14-1 — Shared schemas, private image table and generated migration
  - Generated/applied additive `0012_common_talos.sql` on the confirmed dev DB.
    Private question_images has RLS and a deny-all policy; bank_revision detects
    stale saves. Shared draft/publish validation covers all types and passage groups.
    Full suite 92 files / 1,049 tests passed; typecheck and lint passed (existing warning).
- [x] P14-2 — Transactional document and private image APIs with endpoint tests
  - Authenticated transactional document CRUD, owner-scoped image upload/renew/delete,
    exact image-source validation, revision conflicts and reference blocks. Private
    images and passage/essay groups copy independently into quizzes. Real dev API/JWT/
    Drizzle/Storage verification passed and cleaned all synthetic fixtures. Full suite
    96 files / 1,093 tests passed; typecheck and lint passed (existing warning).
- [x] P14-3 — Reference modal and functional bank editor
  - All five cards open functional editors. Reused Tiptap/KaTeX for questions,
    options, explanations and passages; private uploads and signed-link renewal,
    radio answers, gap answers, manual essays and group draft/publish are connected.
    Existing bulk entry and science palettes remain. Browser chooser checks passed
    at 390/1280px in both themes, including focus, Escape and 44px targets. Full
    suite passed: 99 files / 1,112 tests using thread workers; lint/typecheck passed.
    Corrected a loader timer assertion and the quiz-render test's Windows timeout
    during the required full-suite checks without changing their product behavior.
- [x] P14-4 — Live/visual verification, required checks and documentation
  - Real dev JWT/Drizzle/Storage integration verified all five types, lenient
    drafts, strict publishing, revisions, protected images and independent quiz
    copies. Real HTTP/browser checks verified all five editor entry points and
    saved documents, Tiptap typing, LaTeX and image insertion, draft reload and
    publishing. Checked 390px/1280px layouts, both themes, 44px targets (including
    radio labels), focus/Escape and no horizontal overflow after animations settle.
    Synthetic fixtures and Storage objects were removed after each verification.
  - Full suite: `pnpm test --pool=threads --maxWorkers=2` passed 99 files / 1,112
    tests. Typecheck and lint passed; only the existing client-fetch navigation
    warning remains. Thread workers avoided local fork-startup timeouts. Updated
    DESIGN, screen specs, README and QUESTION-BANK-TODO. Todoist sync remains
    unavailable without the Rube/Todoist connector; no production deployment.

## Phase 15 — Loading states

Board request (2026-11-15): port the three loading states from the supplied reference file (`DOS Site Loader.html`) — the page loader, the skeleton shimmer and the busy-button spinner — and nothing else. Motion is not a new design direction: it fills the gaps where the app previously showed nothing or a bare pulse.

- [x] P15-1 — Motion foundation in `globals.css`
  - `--dos-shimmer` added to both `:root` and `.dark` (the skeleton sweep is the one colour a token didn't already cover); `--font-brand` maps the brand wordmark to the already-loaded Fraunces face, matching the reference's serif `.brand`.
  - Keyframes `dos-flip`, `dos-bob`, `dos-slide`, `dos-sweep`, `dos-rot` plus unlayered `.dos-page-loader` / `.dos-book*` / `.dos-progress` / `.dos-shimmer` / `.dos-spinner` classes. Unlayered on purpose: the repo-wide `@layer base` reduced-motion rule would otherwise beat a layered fallback.
  - Reference bug fixed rather than copied: `.leaf:nth-child(3|4)` never matched (children 3 and 4 are the two `.half` elements), so all three leaves flipped in unison. Leaves are staged by `data-leaf="1|2|3"` instead.
  - `prefers-reduced-motion: reduce` keeps the layout: third leaf pre-flipped, progress bar held at 60%, shimmer and spinner stilled. No frozen empty bar that reads as "stuck".
  - The `.dos-page-loader` radial wash is a scoped exception to the "one signature surface" rule in DESIGN.md §12 — it is part of the supplied reference, it is token-derived, and it exists only inside the loader.

- [x] P15-2 — `PageLoader` in `components/shell/`
  - Brand + optional role pill, 176×112 book with two halves and three staged leaves, bobbing accent spark, sliding progress bar, status line cycling every 1800 ms inside `role="status" aria-live="polite"`.
  - `fullScreen` for gates (`min-h-dvh`), shorter block for route segments (`min-h-[60dvh]`), so a segment loader doesn't push the shell's chrome around.
  - `statusMessageAt()` is exported and pure (trunc, modulo, negative and empty-list safe) so the rotation is unit-tested instead of being asserted through a 1.8 s timer.
  - Copy stays honest: the messages are generic because the loader cannot know what is actually loading.

- [x] P15-3 — Route loaders and auth gates
  - `loading.tsx` for the root, `/admin`, `/teacher` and the student/aspirant group; `RequireRole` and `NotFoundShell` render `PageLoader` instead of their old placeholder text.
  - `FullPageLoading` in `auth-card.tsx` had zero importers and was deleted rather than reimplemented — two loaders would drift apart.

- [x] P15-4 — Shared `Skeleton` upgraded to `.dos-shimmer`
  - One primitive change covers all existing skeleton callers; no per-page skeleton components were added.

- [x] P15-5 — `Spinner` atom in `components/ui/` and busy-button swaps
  - shadcn ships no spinner primitive, so this is the sanctioned hand-rolled case. The ring is `currentColor` with a transparent top border, so one class reads correctly on primary, outline and ghost buttons without variants.
  - Swapped the ad-hoc lucide `Loader2` in login, register, onboarding, password and identifiers. `rich-text-editor.tsx` keeps its icon: it is another session's uncommitted file and does not belong in this change.

- [x] P15-6 — Tests and documentation
  - `page-loader.test.tsx` covers the rotation helper (order, wrap, negative/fractional ticks, empty array) and the rendered loader (polite live region, 1800 ms advance, role pill, `fullScreen` height, custom messages).
  - `DESIGN.md` §12 gained a motion subsection recording the three states, the token mapping and the reduced-motion contract.

## Phase 16 — Sync cleanup and quiz-only question authoring

## Phase 17 — Course session repair and related details

- [x] Explicit session selection on course create/update, matching the database's
  existing session_id constraint. Atomic course/faculty-link saves and readable
  foreign-key errors.
- [x] Course details page, topic details dialog and quiz list preview actions,
  with independent pagination, empty/error/loading states and role checks.
- Academic-session schema was applied before this patch on the connected DB.
  Fresh-database migration baselining remains a separate requirement documented
  in README. No database changes were applied in this task.

- [x] P16-1 — Remove the init loader and config remnants, restore secret ignores,
  and enforce the project guard for start and sync-branch CI. Verified the
  updated guard rejects the original loader and its lifecycle entries.
- [x] P16-2 — Retire both standalone Questions screens and redirect old links to
  the matching Quizzes list. Preserve quiz authoring and existing bank imports.
  Typecheck passed, lint had one existing warning, and all 1,196 tests passed.

## Phase 19 — Flexible quiz counts and topic-first creation

- [x] P19-1–3 — Remove fixed-50 authoring restrictions for both roles and quiz types;
  default creation to Topic; retain publish validation, auth, scope and attempt locks.
  All 1,229 tests, typecheck and the production build pass. Lint has no errors
  and retains one existing auth-client warning. No migrations or live DB writes.
- Saturday automatic fallback generation is not implemented. Define source freshness
  and no-question behaviour before adding a scheduled publisher.

## Open items still needing a real answer from the Board (not blocking dev, but don't let these go silently forgotten)

- [x] Confirm Post-UTME conversion formula (P5-3) — confirmed 2026-08-25: aggregate is out of 100, conversion is the identity (best_score is already a percentage = correct × 2 for the 50-question quiz)
- [ ] Supply a real MSSN logo (P8-6)
- [ ] Confirm exact 2026/27+ session semester dates before that session starts (P7-1's calendar will need a yearly update — this is expected maintenance, not a bug)

## Security repair — PR branches (2026-11-27)

- [x] P16-1 follow-up: removed reintroduced init/config payloads and all tracked
  VS Code files; restored secret ignores and banned both editor directories.
  The guard now scans JS/TS/JSON and extensionless files in full, with both
  quote styles. All 33 isolated regression checks pass; CI runs them too.
  Application tests, lint (one existing warning) and typecheck pass on both
  branches. Production compilation and static generation pass, but the build
  command exits nonzero on Next.js's dependency security advisory check.

## Phase 20 — Quiz Studio integration

- [x] P20-1 Management/create layout and states.
- [x] P20-2 Authoring layout, outline and safe question interactions.
- [x] P20-3 Interactive MathLive + Tiptap + compatible rendering.
- [x] P20-4 Preview/live visual and interaction consistency.
- [x] P20-5 Safe prepublish course/topic changes.
- [ ] P20-6 Scoped checks, build and mobile/desktop visual verification.

## Phase 21 — Automatic Saturday course quizzes

- [x] P21-1 Generation, source selection and release audit state.
- [x] P21-2 Durable individual sampling, resume and correct grading denominator.
- [x] P21-3 Scheduled generation and existing admin readiness screen.
- [x] P21-4 Scoped verification and deployment prerequisites.

### Verification and activation notes (2026-11-28)

- Focused tests cover only changed quiz/editor/preview/live/release/semester and
  migration-adoption sections; no full application test suite was requested.
- 406 focused tests pass across36 affected-section test files; typecheck and
  scoped lint pass. Production build passes on patched Next.js16.4.5; matching ESLint config updated.
- P20-6 remains open for visual sign-off: the browser policy blocked the local
  preview. No screenshots or mobile geometry verification are claimed.
- Weekly generation is implemented, not activated on production. Apply the
  documented academic-session baseline adoption if needed, migrate0016, set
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


## Phase 30 — Quiz activity and student results (2026-12-11)

- [x] P30-1 Admin Quiz Activity and general result release.
- [x] P30-2 Student results, attempt switching and release-gated answer review.
- [x] P30-3 Independent review and integration verification (1,587 tests, lint, typecheck, production build).

Implementation uses the approved DOS-Quiz-Activity HTML. Production database,
score records and quiz availability are not modified during development.

- Browser checks with synthetic responses confirmed student mobile/desktop attempt switching and held-result privacy. Admin Quiz Activity and detail verified at 320/390/768/1024/1280px with synthetic responses, including general release, refreshed counts, audit history, readiness and dark mode. Production verification remains a deployment check. No migration required.

- P30 follow-up: Quiz Activity is an Admin-only tab on Quizzes, not a sidebar item. The older Score Release URL redirects to the tab.
