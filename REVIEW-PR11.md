# PR #11 — Recoverable quiz removal and source reconciliation

Base: main. Head: ariori-dev-sync. Not merged or deployed.

## Result

| Action | Access | Official scores | Retained data |
|---|---|---|---|
| Archive | No new attempts | Preserved | All content and attempts |
| Remove test/invalid | Removed from active list; no new attempts | Original quiz excluded; affected weeks recalculated | All content, attempts, answers, best scores and frozen copies |
| Restore | Unpublished until separately republished | Released eligibility restored; test quizzes stay excluded | Original records and full audit |
| Create as test | Author preview only | Always excluded | Normal authoring content |

The Admin UI previews affected students/attempts/released results. All actions
require the exact title, a reason and the current revision. Removed quizzes have
a dedicated list filter and restore action. There is no permanent quiz deletion.

## CGPA and snapshot protection

Only eligible released Course Quiz results feed official aggregates. Topic/test/
removed results do not. Removal/restoration and recomputation are atomic; a final
removed result clears the stale weekly aggregate. Source removal never rewrites
independent generated questions, attempts or their frozen selected IDs.

## Security reconciliation

Source head 01da0895cd420ff6e4c7ed2c513c648cba8c7d9c reintroduced obfuscated
remote-payload download/execution code in editor/build configuration and init.
Those files were inspected as text and never executed. The updated tree keeps
reviewed main source plus the trusted c8fa9e9 security/dependency configuration,
including DOMPurify 3.5.0. Injected .vscode/init files are removed; branch history
is preserved without a force-push. No claim is made about who introduced the code.

## Verification

- 186 tests across 18 affected endpoint/service/component/scoring/PDF suites passed.
- Typecheck and production build passed; lint: zero errors, one existing navigation warning.
- Migration 0018 applied successfully to isolated localhost PostgreSQL.
- Real-DB archive retained CGPA 3.50; removal recalculated 3.00; final removal cleared
  the weekly row; restoration returned 3.50. Questions, answers, attempts and frozen
  selections remained intact; durable lifecycle history was verified.
- Browser visuals remain unverified: cloud browser could not connect to local preview.

## Rollout / production cleanup

Migration 0018 is additive and must be applied before deploying the new application.
It does not delete data or retroactively classify existing quizzes as tests.
The connected project is labelled dos-site-dev; production identity confirmation
is pending. No production quiz data has been inspected or changed. After identity
is confirmed, review quiz metadata/content and usage, recoverably remove only
candidates assessed above 90% confidence, and ask the user about uncertain cases.

CI dependency-audit follow-up: pin cross-spawn 7.1.1 for GHSA-w3gc-668g-rf8f.
High/critical audit now passes (11 moderate and 2 low advisories remain).
The security guard regression suite also passed all 33 cases.
