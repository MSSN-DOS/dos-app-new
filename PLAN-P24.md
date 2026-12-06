# P24 — Nested equation templates

Route templates and symbols into the active MathLive expression for the same rich
editor, preserving selection across the palette. New expressions use one portable
LaTeX node. Prefer expression slots, support selected-expression wrapping and
previous/next empty-slot navigation inside the existing panel. Preserve the nine
action toolbar, storage/rendering contract, read-only states and student markup.

Integration with P25 preserves typed blur formatting, chemistry, function guidance
and bulk imports. The existing main PLAN.md is retained unchanged; this scoped
file records the P24 plan alongside it without re-uploading historical contents.

Integration verification: 92 focused editor, parser, bulk and rendering tests pass;
TypeScript, scoped ESLint and production build pass. The conflict resolution keeps
P24 cursor/selection routing and P25 typed/pasted function conversion together.
