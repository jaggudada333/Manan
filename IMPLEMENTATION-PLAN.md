# Manan improvement plan

## Phase 1 — Presentation and navigation

- Clarify the landing outcome and make sample loading explicitly reader-initiated.
- Add the Read → Explain → Review journey and a genuine evidence/recall example.
- Add a route to saved books, clean primary navigation and a structured footer.
- Preserve motion while adding reduced-motion behavior and keep private tools secondary.

## Phase 2 — Library and backup

- Reuse the existing library and card stores.
- Add rename, page deletion and book deletion confirmations.
- Add page counts, resume summaries and approximate browser storage usage.
- Add a versioned JSON backup and validated merge/replace restore flow.

## Phase 3 — Recovery and accuracy

- Audit OCR and async work for stale results, duplicate submissions and storage failures.
- Preserve source corrections, saved reflections and recall exclusions.
- Keep obsolete media playback and microphone cleanup in the existing flows.

## Phase 4 — Evidence

- Keep the reader's original and revised reflection separate.
- Make source evidence and saved recall actions obvious.
- Distinguish exact quote validation from interpretation correctness.

## Phase 5 — Privacy and operations

- Update Help and README copy to distinguish browser-local data from provider-retained material.
- Document backup exclusions and restore limitations.

## Phase 6 — Tests and handoff

- Extend existing standalone regressions.
- Run targeted tests, the full relevant suite, lint, TypeScript and production build.
- Use mocked browser routes for visual verification and record live-provider work as untested.

## Baseline

- Git: clean `main`
- ESLint: pass
- TypeScript: pass
- Production build: pass
- Library/source-revision script: 25 checks pass
