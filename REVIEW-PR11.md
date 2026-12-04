# PR #11 review and conflict resolution

Review date: 2026-12-04. Repository: MSSN-DOS/dos-app-new.
PR remains an inspection PR targeting `temp-branch`; it is not merged to production.

## Inputs

| Branch | Reviewed head |
| --- | --- |
| Ariori sync | `91dbdc26535bc935d228ee15572faf66519efa0e` |
| Current main | `7e49b7134fec67765ec788c174f3bdd02e15284a` |
| Inspection base | `f55f71a0fa3f398c123cb470749d648dcc9a7281` |

## Findings and resolution

| Priority | Finding | Resolution |
| --- | --- | --- |
| High | The sync deletion route removes recorded attempts, answers and best scores. Its title/attempt checks happen before the deletion transaction. This replaces the current archive protection. | Retained current main's transactional, locked deletion flow: attempted quizzes return `QUIZ_HAS_ATTEMPTS` and can be archived; published quizzes without attempts require title confirmation. No destructive override added. |
| High | The sync branch's migration journal stops at 0014, despite an additional competing 0015 session migration. It also predates weekly-release metadata. | Retained main's committed baseline migration 0015, weekly migration 0016 and selection metadata migration 0017, with their existing snapshots/journal. Removed the competing unregistered 0015. No generated SQL was hand-edited and no migration was run. |
| High | Older authoring, navigation and validation conflict with the shipped Structure workspace, three-type editor, nested formulas, function-based bulk input, cumulative weekend service and page guides. | Retained the current main implementation and its tests. Did not resurrect standalone Question Bank pages, fixed-50 teacher authoring, old formula palettes or the eager weekly scheduler. |
| Medium | Ten duplicate React authentication files were placed under `drizzle/auth/`. An old publishing helper remained outside the current implementation. | Removed these stale, misplaced copies; the live auth and publish components remain in their existing source locations. |
| Medium | Conflict markers and CRLF/LF churn obscure the functional diff. PR #11 conflicts with both current main and the inspection base. | Resolved 87 file conflicts against main and 95 against the inspection base. Reused main's source files instead of accepting stale or formatting-only variants. Preserved all three branch histories without a force push. |
| High | A fresh dependency audit reports DOMPurify `<3.5.0` via jsPDF under GHSA-hrxw-jjj6-2g2j. | Pinned the affected dependency to 3.5.0 with the existing pnpm override pattern and regenerated the lockfile. Kept the audit gate enabled. |

Advisory reference: https://github.com/advisories/GHSA-hrxw-jjj6-2g2j

## Preserved behaviour

- Eligible students start weekend Course Quizzes on Saturday/Sunday in Africa/Lagos.
- One shared course/week pool; independent saved per-attempt selections, not per-student quiz copies.
- Published manual Course questions have priority, with minimum eligible topic coverage.
- Only released Course Quiz results feed CGPA/Post-UTME; Topic Quiz scores do not.
- Existing attempt limits, exact gap grading, held-score visibility and archive safeguards remain.
- Teacher/admin question creation remains Options, Fill in the gap and True/False, with flexible authored counts.
- Structure consolidation, inline topic creation, nested maths, bulk functions and replayable page guides remain.
- Guarded tooling, secret ignores and the ban on tracked editor-staging directories remain.

## Final scope

All application source and migration blobs match reviewed main. The only new runtime
input compared with main is the DOMPurify dependency patch; the other additions are
this report and the scoped P28 plan/state files. The sync branch contributes no
additional safe feature that is not already present in main. This reconciliation
prepares the inspection PR; it does not introduce permanent deletion of student results.

## Validation

180 focused tests in 17 suites and 33 security-guard regressions passed.
TypeScript, the patched production build and the high/critical dependency audit
passed. Repo lint has zero errors and one unchanged auth-navigation warning;
11 moderate and 2 low dependency findings remain outside this patch. Direct
DOMPurify reparse safety and PDF generation smoke checks passed.
Validation details are recorded in STATE-P28.md. No production data was queried,
changed or deleted. No production deployment or merge was performed. No additional
browser walkthrough was required for unchanged application source; the dependency
patch receives PDF/export checks and a production build.
