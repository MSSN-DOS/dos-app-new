# P28 — Reconcile Ariori inspection PR #11

Review sync head 91dbdc2 against inspection base f55f71a and verified main 7e49b71.
Resolve divergent history without force-pushing or merging to production. Preserve
current quiz archive/deletion rules, released-score calculations, structure,
three question types, nested/bulk maths, on-demand weekend quizzes and page guides.
Remove stale duplicate auth files and the unregistered competing session migration.
Keep the current generated migration chain and security/dependency guards intact.
Audit any remaining source-only contribution before porting it; do not manufacture
new functionality if all safe work is already incorporated in main.
Patch any high/critical audit failure without weakening the security gate.
Run scoped lifecycle, grading, weekend and guide regression tests, lint, typecheck,
security checks and build. Publish a review report, update PR #11, verify conflicts
are cleared, and leave the PR open for the user's merge decision. No DB writes.
