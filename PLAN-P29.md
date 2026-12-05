# P29 — Recoverable quiz removal

Implement the user's approved archive/remove/restore policy in the existing Admin quiz UI.
Archive preserves official scoring. Remove retains all quiz content, attempts, answers and
frozen weekend copies while excluding the original assessment from official aggregates.
Restore reinstates score eligibility but leaves access unpublished. New test quizzes are
explicitly marked and never feed official results or future weekend pools.

Require title, reason and current revision. Record actor/reason/time in existing quiz rows.
Serialize generation/removal by course and aggregate writes by week. Generate additive
migration 0018 through Drizzle; never permanently delete production quiz data.

Review production metadata only after verifying which connected project serves production.
Classify using substantive evidence, not just a word such as "test" in an academic title.
Only recoverably remove cases assessed above 90%; send all uncertain candidates to the user.

Security prerequisite: remove reintroduced loader/config changes from source head
01da0895 without executing them. Preserve the reviewed c8fa9e9 security tree and
source ancestry; never force-push or discard unrelated reviewed application changes.
