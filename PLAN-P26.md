# P26 — On-demand cumulative Course Quizzes

Build one shared course/week quiz on the first authorized student Start request.
Show the banner only Saturday/Sunday Africa/Lagos; reject weekday start requests.
Use all published manual Course/Topic Quiz history in the current course offering.
Reserve one question per eligible topic, then sample manual Course questions before
Topic questions. Preserve immutable shared snapshots and existing per-attempt IDs,
answers, timing, score holding and attempt limits. Never clone a quiz per student.
Use the same transaction lock for every generation entry point; stop scheduled
pre-generation. Preserve legacy automatic quiz sampling and existing attempts.
Add source metadata and coverage diagnostics, scoped tests, typecheck, lint/build,
and desktop/mobile verification where the preview environment permits.
