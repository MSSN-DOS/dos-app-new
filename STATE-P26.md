# P26 — On-demand cumulative Course Quizzes

- [x] Weekend-only student course listing/banner and authenticated Start endpoint.
- [x] Cumulative shared pool with manual Course Quiz priority and topic coverage.
- [x] Frozen source metadata and stable per-attempt sampling, legacy compatibility.
- [x] Scheduler retirement, readiness updates and focused verification.

Validation: 100 tests passed across 10 affected suites, strict scoped ESLint with
zero warnings, TypeScript and production build passed. Browser walkthrough was
attempted but navigation/DOM tools timed out; desktop/mobile visual review is
not verified. Test-clock fixtures live outside the repository.

Deployment: apply generated additive migration `0017_redundant_mystique.sql`
(`weekly_quiz_releases.selection_metadata`, nullable JSONB) before deploying.
Production database migration has not been run by this change. Existing release
rows keep the legacy sampling policy; new releases use cumulative Course-first
sampling. One shared snapshot is bounded to 500 questions and each attempt to
50 questions. More than 50 eligible topics requires administrator review.
