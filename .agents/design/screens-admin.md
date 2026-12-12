# Screen Specs — Admin

### `/admin/structure` — Unified Structure workspace (P18)

This supersedes the individual admin structure screens and standalone Admin Topics
below. Teacher Topics remains unchanged. Use the existing admin shell, theme tokens,
shadcn sheets, dialogs, selects and command menu.

- Desktop: session/search/new toolbar, lazy browser on the left, selected record on
  the right. Mobile: browse or details with Browse/Search/Setup/New controls.
- Faculties contain departments and faculty-wide offerings; shared offerings have
  their own branch; global levels remain separately manageable. No department-level
  membership filter may hide an existing department course.
- Query URL: `kind`, `id`, `session`, `topicPage`, `quizPage`. A session change clears
  course/topic selection. Search runs across sessions and opens a result's session.
- Reads: `GET /api/admin/structure/workspace` for root, branch, search and editable
  records; existing `GET /api/teacher/catalog/:id` for related details/previews.
- Writes: existing resource CRUD; `POST /api/admin/structure/workspace` for atomic
  copy-to-session or paste-topics. Reuse shared Zod validation on both boundaries.
- Every request handles loading, retryable errors and honest empty states. Destructive
  actions retain reference guards, rejected saves retain input, and dirty sheets ask
  before closing. Copy is disabled when there is no other session. Setup reminders
  are neutral, not validation failures. Do not display prototype/demo controls.

All screens in this file: **Guard:** `role = admin`. All live under an `(admin)` layout with a persistent left-nav (Dashboard, Structure, Teachers, Students, Aspirants, Topics, Questions, Quizzes, Content, Leaderboard, Quiz Activity, Settings) — build that shell once (P2-1) and every screen below renders inside it.

> **Shared authoring screens.** `/admin/topics`, `/admin/quizzes` and `/admin/quizzes/[id]` share components with their teacher counterparts. See `screens-teacher.md` for those specs. The former `/admin/questions` page redirects to `/admin/quizzes`, keeping admins in their own shell.

---

### `/admin` — Dashboard
- **Task:** P8-2
- **Purpose:** Landing screen after login. At-a-glance counts + the two things Admin needs to act on regularly.

**Wireframe**
```
FRAME: Admin — Dashboard
  STAT ROW: [ Students: N ] [ Aspirants: N ] [ Teachers: N ]
  LIST ROW: Pending score releases | count | pill (links to /admin/scores/release)
  ACTION ROW: [Upload PDF/Article] [Manage Teachers]
```

**Data / API:** `GET /api/admin/dashboard` — aggregate counts + held-attempt count. One combined endpoint, not four separate round trips.

**States:** loading (skeleton stat cards) · error (retry).

---

### `/admin/structure/levels`
- **Task:** P2-3
- **Purpose:** CRUD for the flat list of Levels (100–600).

**Wireframe**
```
FRAME: Structure — Levels
  ACTION ROW: [+ Add level]
  LIST ROW: 100 | [Edit] [Delete]
  LIST ROW: 200 | [Edit] [Delete]
  ...
```

**Data / API:** `GET/POST/PATCH/DELETE /api/admin/structure/levels`. Delete should warn/block if any `department_levels` row references it.

**States:** loading · empty ("No levels yet — add your first one") · error · delete-confirm (modal, since this can cascade).

---

### `/admin/structure/faculties`
- **Task:** P2-4
- **Purpose:** CRUD for Faculties — the top of the academic hierarchy.

**Wireframe**
```
FRAME: Structure — Faculties
  ACTION ROW: [+ Add faculty]
  LIST ROW: Faculty of Science | 4 departments | [Edit] [Delete]
  LIST ROW: Faculty of Engineering | 6 departments | [Edit] [Delete]
```

**Data / API:** `GET/POST/PATCH/DELETE /api/admin/structure/faculties`. List response includes a department count so the list is informative without a drill-in.

**States:** same pattern as Levels. Delete should block (not cascade silently) if departments exist under it.

---

### `/admin/structure/departments`
- **Task:** P2-5
- **Purpose:** CRUD for Departments, each scoped to one Faculty, with a multi-select for which Levels apply to it.

**Wireframe**
```
FRAME: Structure — Departments
  FIELD: Filter by Faculty -> [ select, optional ]
  ACTION ROW: [+ Add department]
  LIST ROW: Materials & Metallurgical Engineering | Faculty of Engineering | Levels: 100-500 | [Edit] [Delete]

FRAME: Add/Edit Department (modal or inline panel)
  FIELD: Name -> [ text input ]
  FIELD: Faculty -> [ select ]
  FIELD: Active Levels -> [ multi-select checkboxes, e.g. 100 ☑ 200 ☑ 300 ☑ 400 ☑ 500 ☐ 600 ☐ ]
  ACTION ROW: [Save: primary] [Cancel]
```

**Data / API:** `GET/POST/PATCH/DELETE /api/admin/structure/departments`, writes to `department_levels` as a set-replace on save (not incremental add/remove calls).

**States:** loading · empty · error · save-validation (must pick a Faculty and at least one Level).

---

### `/admin/structure/courses`
- **Task:** P2-6
- **Purpose:** CRUD for Courses — the most complex structure screen, due to the 4 scope types.

**Wireframe**
```
FRAME: Structure — Courses
  FIELD: Filter by Department / Level / Semester -> [ selects, optional ]
  ACTION ROW: [+ Add course]
  LIST ROW: MAT 101 | Mathematics | 100L | Harmattan | Department scope | [Edit] [Delete]
  LIST ROW: GNS 101 | — | 100L | Harmattan | General scope | [Edit] [Delete]

FRAME: Add/Edit Course (modal or inline panel)
  FIELD: Code -> [ text input, e.g. "MAT 101" ]
  FIELD: Title -> [ text input ]
  FIELD: Level -> [ select ]
  FIELD: Semester -> [ Harmattan / Rain toggle ]
  FIELD: Scope type -> [ select: Department / Faculty / General / Interfaculty ]
  FIELD (if Department scope): Department -> [ select ]
  FIELD (if Faculty scope): Faculty -> [ select ]
  FIELD (if Interfaculty scope): Faculties -> [ multi-select, 2+ required ]
  ACTION ROW: [Save: primary] [Cancel]
```

**Data / API:** `GET/POST/PATCH/DELETE /api/admin/structure/courses`. The scope-dependent field block should show/hide reactively as `scope_type` changes — mirror the DB CHECK constraint in `DESIGN.md`/schema client-side so a bad combination can't even be submitted.

**States:** loading · empty · error · scope-validation (the right field(s) must be filled for the chosen scope, everything else must be empty — this is the one screen where getting the conditional logic wrong silently breaks course visibility platform-wide, test it carefully).

---

### `/admin/teachers`
- **Task:** P2-7
- **Purpose:** Create and list Teacher accounts. Teachers don't self-register (`DESIGN.md` §7).

**Wireframe**
```
FRAME: Teachers
  ACTION ROW: [+ Add teacher]
  LIST ROW: Ibrahim, S. — staff_id: STF-014 | 12 quizzes published | [Deactivate]

FRAME: Add Teacher (modal)
  FIELD: Full name -> [ text input ]
  FIELD: Staff ID -> [ text input ]
  FIELD: Initial password -> [ text input, Admin sets this ]
  ACTION ROW: [Create account: primary] [Cancel]
```

**Data / API:** `GET/POST /api/admin/teachers`, `PATCH /api/admin/teachers/[id]` for deactivate (`users.is_active = false`, don't hard-delete — quiz/question authorship references would break).

**States:** loading · empty ("No teachers yet") · error · duplicate-staff-id error.

---

### `/admin/students`
- **Task:** P8-1
- **Purpose:** Searchable directory of all Students, with drill-down into an individual's performance history.

**Wireframe**
```
FRAME: Students
  FIELD: Search -> [ text input: name or matric no. ]
  FIELD: Filter -> [ Faculty / Department / Level selects, optional ]
  LIST ROW: Bello, A. — MAT/2023/0142 | Chemical Eng · 300L | CGPA 4.21 | [View]

FRAME: Student Detail (drill-down, /admin/students/[id])
  STAT ROW: [ Current CGPA ] [ Quizzes taken ]
  LIST ROW: per-week CGPA history
  LIST ROW: per-quiz attempt history (course + score + released status)
```

**Data / API:** `GET /api/admin/users/students?search=&facultyId=&departmentId=&levelId=`, `GET /api/admin/users/students/[id]`.

**States:** loading · empty (no matches) · error · pagination (this list can get large — paginate or virtualize, don't load all students at once).

---

### `/admin/aspirants`
- **Task:** P8-1
- **Purpose:** Same pattern as `/admin/students`, scoped to Aspirants and Post-UTME instead of CGPA.

**Wireframe**
```
FRAME: Aspirants
  FIELD: Search -> [ text input: name or JAMB reg no. ]
  LIST ROW: Yusuf, F. — 202612345678AB | Aspiring: Medicine & Surgery | Post-UTME 38/50 | [View]
```

**Data / API:** `GET /api/admin/users/aspirants?search=`, `GET /api/admin/users/aspirants/[id]`. Same detail-drill-down shape as Students, swap CGPA for Post-UTME history.

**States:** same as `/admin/students`.

---

### `/admin/content`
- **Task:** P6-2
- **Purpose:** Upload PDFs / write articles. Admin-only (`DESIGN.md` §6).

**Wireframe**
```
FRAME: Content — Upload
  FIELD: Type -> [ PDF / Article toggle ]
  FIELD: Title -> [ text input ]
  FIELD (if PDF): File -> [ file picker, PDF only ]
  FIELD (if Article): Body -> [ rich text area ]
  FIELD: Scope -> [ Student: Course select  |  Aspirant: JAMB Subject select ]
  ACTION ROW: [Publish: primary]

FRAME: Content — Existing
  LIST ROW: "Week 4 Reading" | PDF | CHE 301 | [Delete]
  LIST ROW: "Understanding Reaction Kinetics" | Article | CHE 301 | [Delete]
```

**Data / API:** `POST /api/admin/content` (multipart for PDF), writes to Supabase Storage at the path from `DESIGN.md` §6, then `content_items`. `GET/DELETE /api/admin/content`.

**States:** loading · uploading (progress, PDFs can be large) · empty · error (file too large / wrong type) · scope-required-error (must pick exactly one of Course or JAMB Subject, not both, not neither).

---

### `/admin/quizzes`
- **Task:** P3-4 (shared view); create-flow rebuilt in P12-10 (2026-11-19 pass)
- **Purpose:** The Admin's list + create entry point for Topic and Course quizzes. Renders the shared `QuizzesView`/`NewQuizDialog`, so the admin and teacher screens cannot drift apart. The builder lives at `/admin/quizzes/[id]` — the `/teacher/quizzes/[id]` spec plus the Admin-only availability panel (P9-1).

**Wireframe**
```
FRAME: Quizzes
  HEADER: eyebrow "Quizzes" | title "Quizzes"
          note: Topic quizzes are ad-hoc. Course quizzes run weekly (Sat-Sun) and
                feed CGPA / Post-UTME. Drafts unlock the builder.
  ACTION: [New quiz]
  STAT ROW: [ Total: N ] [ Topic: n in view ] [ Course: n in view ]
  FILTER BAR: [ Type: All / Course / Topic ] [ Course select ]
  LIST ROW: Title | Course Quiz pill | MAT 101 | 12 questions | Draft pill | [Edit]
  PAGINATION: [ Prev ] page x of y [ Next ]

FRAME: New Quiz — phone bottom sheet, centred dialog from md up
  HEADER: brand mark | "New quiz" eyebrow | "Create a draft"
          note: set the essentials now - questions, settings and preview come next
  SECTION 1 "Quiz basics"
    FIELD: Title -> [ text, max 200, live counter ]
    FIELD: Quiz type -> [ Course: weekly, official score | Topic: ad-hoc, practice ]
  SECTION 2 "Scope & schedule"
    FIELD (Course Quiz only): For -> [ Students: university course | Aspirants: JAMB subject ]
    FIELD: Course select (Student) or JAMB subject select (Aspirant)
    FIELD (Topic Quiz only): Topic -> [ select, loaded for the chosen course ]
    FIELD (Course Quiz only): Week -> [ date, prefilled to the next Saturday ]
    NOTE (Topic Quiz): "Topic quizzes are course-scoped practice, so JAMB subjects are not offered here."
  SUMMARY CARD: title (or "Untitled quiz") | scope line | "Question builder opens next"
  ACTION ROW (sticky footer): [Cancel] [Create & continue ->]
```

**Business rules**
- Topic Quiz is always course-scoped: choosing Topic hides the Students/Aspirants choice, forces the track back to `course` and clears any selected JAMB subject. Topic + JAMB is unreachable in the UI, not just rejected by the API.
- JAMB subjects are offered for Course Quizzes only (`DESIGN.md` §5 Post-UTME).
- The common path is preselected: Course Quiz → Students → `weekStart` = next Saturday. Title + course + create is the whole flow.
- Form readiness is the shared `quizCreateSchema` (the same schema the POST route validates), not a hand-written parallel check. The primary button stays disabled until it passes; if it fails, the first issue message is shown inside the sheet.

**Data / API:** `GET /api/teacher/quizzes?type=&courseId=&page=&pageSize=`, `POST /api/teacher/quizzes` → `{ id }`, then route to `/admin/quizzes/{id}`; `GET /api/teacher/topics?courseId=` for the Topic options. Routes are guarded `admin + teacher`, so the admin shell uses them unchanged. The builder adds `PATCH /api/admin/quizzes/[id]/window`.

**States:** catalogue loading (form controls disabled behind a skeleton) · catalogue error + Retry · topic list loading · topic list error + Retry · topic list empty ("no topics for this course yet") · validation error (`role=alert`, inline) · submitting (`Spinner` + "Creating…", button disabled, Cancel still available) · success (toast, then the builder) · server error (message in the sheet and a toast) · list loading / empty / error with retry. Mobile: sheet anchored to the bottom with a sticky footer, every input and choice ≥44px, body text ≥16px, no horizontal scroll; desktop: centred dialog.

---

### `/admin/leaderboard`
- **Task:** P5-6
- **Purpose:** Two separate rankings — Student and Aspirant never merge (`DESIGN.md` §5).

**Wireframe**
```
FRAME: Leaderboard — Students
  FIELD: Week -> [ select, defaults to most recent released week ]
  LIST ROW: #1 | Bello, A. | CGPA 4.62
  LIST ROW: #2 | Suleiman, K. | CGPA 4.55
  NOTE: Admin-only. Not visible to students.

FRAME: Leaderboard — Aspirants
  LIST ROW: #1 | Yusuf, F. | 47/50
  LIST ROW: #2 | Okoro, C. | 45/50
```

**Data / API:** `GET /api/admin/leaderboard?track=student|aspirant&week=`. Only ever queries released weeks (per the schema comment on `cgpa_records`/`post_utme_scores`).

**States:** loading · empty (no released week yet) · error.

---

### `/admin/scores/release` — Quiz Activity
- **Task:** P5-1, extended by P30-1.
- **Purpose:** Track published quizzes and student submissions; release pending
  results together rather than student by student.

**Layout:** Mobile-first heading, aggregate counts, status tabs and search/type
filters. Responsive table/cards show quiz/course, author/publication, unique
participants, submissions, pending/released counts and status. Open a quiz to see
paginated participants, expandable attempts and durable release history. Use the
existing quiz preview. Preserve weekend readiness within this screen.

**Release:** One general Release all results action per quiz, with confirmation.
No individual student checkboxes or per-attempt release buttons. Keep bulk-by-week
compatibility. Essay grading must finish first. The server checks the Admin role,
serializes release, records actor/time/count and recomputes eligible official scores
in the same transaction. Newly submitted attempts stay pending for the next release.

**States:** loading, retryable error, no published quizzes, no matching results,
no submissions, all results released, ungraded essays, confirmation, pending
mutation and successful refreshed counts. No sample data in product screens.

---

### `/admin/settings/semester`
- **Task:** P7-3
- **Purpose:** Auto/manual toggle for the active semester, and the override picker (`DESIGN.md` §8).

**Wireframe**
```
FRAME: Semester Settings
  FIELD: Mode -> [ Auto (calendar-driven) / Manual override — toggle ]
  NOTE (auto mode): Active semester: Rain — derived from today's date against the 2025/26 calendar.
  FIELD (manual mode only): Override -> [ Harmattan / Rain select ]
  ACTION ROW: [Save: primary]
  NOTE: Manual mode is a safety net for when real dates drift from the hardcoded calendar — auto is the default.
```

**Data / API:** `GET/PATCH /api/admin/settings/semester` — reads/writes the single-row `semester_settings` table.

**States:** loading · saving · error. This screen is low-traffic (Admin visits rarely) — no need for elaborate empty states, just a sane default (`mode: 'auto'`) on first load.
