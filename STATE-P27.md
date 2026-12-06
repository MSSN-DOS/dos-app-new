# P27 — Page guides

- [x] Accurate teacher/student/aspirant guides with feature coverage.
- [x] Responsive, accessible popovers and header replay control.
- [x] Safe anchor fallback, completion persistence and route cleanup.
- [x] Scoped tests, lint, typecheck, build and visual verification.

Validation: 33 scoped guide/lifecycle and existing tour endpoint tests passed;
TypeScript, scoped ESLint and the production build passed. Browser checked the
real popover component in an isolated visual fixture at desktop and 388px CSS
viewport widths: 16px body text, 44px controls, no horizontal overflow, light/dark
appearance, Next/Back, close and replay. This is component visual verification,
not a signed-in walkthrough of every live page. Fixture-only providers, routes,
and same-origin embedding headers are outside this branch. No DB changes.
