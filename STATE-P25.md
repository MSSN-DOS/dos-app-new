# P25 — Function-based bulk formatting

- [x] Structured Options, Fill in the gap and True/False question blocks.
- [x] Existing Tab rows retained, batches limited to 100, atomic validation.
- [x] Bounded nested function maths stored as editable LaTeX atoms.
- [x] Normal question/option paste supports the same notation.
- [x] Compact help, examples, AI instructions with clipboard fallback, paginated preview.
- [x] 57 focused parser/component/rendering tests, typecheck, scoped lint and build pass.
- [x] Browser verified import, guide copy, option paste and persistence after reload.
- [x] Desktop and 340 CSS px dialog geometry reviewed; inherited footer overflow fixed.

No new dependencies, migrations or production data writes.
Deployment checks remain pending until deployment.

Historical STATE.md upload was excluded following automatic approval review;
this file contains only the scoped implementation and verification notes.

## Typed functions and chemistry follow-up

- [x] Blur conversion, syntax reference, chemistry notation and scoped verification.

Verification (2026-11-30): 76 focused parser/editor/component/rendering tests,
typecheck, scoped ESLint and production build pass. Browser verified typed option
blur conversion, invalid-input retention, rendered chemistry and syntax guidance
at 340 CSS px without overflow. Formatting has a separate Undo step.
