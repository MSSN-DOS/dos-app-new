# P29 — Recoverable quiz removal status

- [x] Replace permanent DELETE with a fail-closed conflict and Admin archive/remove/restore API.
- [x] Persist removal, scoring eligibility, immutable test designation and durable audit history.
- [x] Preserve quiz questions, media, attempts, answers and frozen weekend copies.
- [x] Recompute CGPA/Post-UTME atomically; clear stale aggregates when no eligible result remains.
- [x] Add impact preview, title/reason confirmation, removed filter and restoration UI.
- [x] Exclude test/removed sources from future generation and test quizzes from learner access.
- [x] Generate additive 0018 migration and verify on isolated local PostgreSQL.
- [x] Verify affected endpoint, service, score and component tests, typecheck, lint and build.
- [ ] Browser visual verification: cloud browser cannot reach local preview (connection refused).
- [ ] Verify production database identity, inspect candidate quiz metadata and report uncertain cases.
- [ ] Apply migration to the verified production database before deploying application changes.
- [ ] Recoverably remove confirmed >90% test candidates; verify aggregate and snapshot invariants.

Connected project is labelled dos-site-dev (rkmuitqrasbiwijjmqbp); the user has been asked
whether this is burhan.com.ng's production DB. No production records have been queried or changed.

Local PostgreSQL verification: all migrations applied; archive retained 3.50 CGPA; removing
one released assessment changed it to 3.00; removing the last cleared the weekly row; restore
returned 3.50. All questions, answers, attempts and frozen selected IDs remained intact.

Review found a later source head 01da0895 reintroducing obfuscated remote-code
loaders in editor/build configuration, .vscode and init. None were executed.
The merge preserves that head's ancestry while retaining reviewed main application
and trusted c8fa9e9 dependency/security configuration, removing all injected files.
DOMPurify 3.5.0 pin from the existing PR is retained.

CI dependency-audit follow-up: pin cross-spawn 7.1.1 for GHSA-w3gc-668g-rf8f.
High/critical audit now passes (11 moderate and 2 low advisories remain).
The security guard regression suite also passed all 33 cases.
