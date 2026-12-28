# Books, source correction and Read → Explain → Review

## Reading journey

1. Open `/read`, name a book and choose its source and thinking languages. Scan a page or explicitly choose the Marathi sample.
2. Check the extracted paragraphs against the saved photo. Blank paragraphs, more than 2,000 characters per paragraph, more than 40 paragraphs or more than 16,000 total characters are rejected. Confirm to continue. Corrections do not call OCR again.
3. **Read** retains narration, Both mode, Word Lens, spoken Q&A, read-along coaching, speed and page-audio sharing.
4. **Explain** offers a typed/recorded reflection and an evidence map. Optional family audio and private Voice Agents/Cowork tools remain available in an expandable panel.
5. **Review** lists the current page's saved questions/words and opens spoken recall filtered to its book. Practise anyway retains the existing non-scheduling practice behaviour.
6. **Your books / next page** resumes any saved page or appends another page to the active book. Start a new book creates a separate library entry. A book's language pair stays fixed.

## What is stored

`lib/client/library.ts` stores a versioned library in IndexedDB (`manan:library:v1`). Each book has a stable ID, title, language pair, ordered pages and last-opened page. Each page retains the photo Blob, original OCR blocks, current blocks, source revision, checked state, guided step and last active paragraph. Paragraph highlighting coordinates remain attached to their original blocks; correction does not re-layout the photo.

Reflection drafts are written locally as they change. The explicit Save reflection action remains available. The reflection recording and validated evidence map are also saved per page/source revision, avoiding repeat transcription or guide generation merely to resume a page. Transient Q&A, read-along attempts and an active voice conversation are not resumed automatically.

Photos and recorded reflection clips now persist locally. No server database, account or cross-device sync was added. Clearing browser site data removes the library. Provider calls still send the relevant content to Sarvam explicitly; private Cowork conversations/artifacts can persist in the provider account. Storage limits depend on the browser. A failed local save keeps extracted text in the open tab and offers a storage retry without new OCR; it is not durable until that save succeeds.

## Correcting an existing page

Correct page text opens the original photo beside editable paragraphs. Confirming identical trimmed text does not increase the revision. Changed text increments the revision and returns to Read. The original extraction stays available through Restore original extraction; it is not silently overwritten.

Changes clear in-memory narration/translation state, Q&A, Word Lens, coach output and prepared page sharing. Page-scoped recall cards from an older source revision are excluded by `loadCards`, including in Recall and Cowork selection. Source-versioned evidence, dubbing receipts and Cowork review receipts are not reused for the changed page. The saved reflection text is copied forward for the reader to recheck. The old recording is not copied into a revised source context.

Existing unscoped recall cards remain available through All books. Existing legacy text-keyed reflections are not deleted. When matching text is loaded into a book and its note is empty, Restore a previous reflection for this text explicitly imports the old note into that page; separate new books do not silently share it. Since older versions did not save page photos or book IDs, old sessions cannot be reconstructed automatically as books; the existing sample can be scanned once into a new book.

## Verification without provider credits

```powershell
node scripts/test-library.mjs
node scripts/test-reading-features.mjs
node scripts/test-dubbing.mjs
node scripts/test-agent-tools.mjs
node --experimental-strip-types --test lib/server/model-output.test.mjs
npx tsc --noEmit --incremental false
npm run lint
npm run build
```

`test-library.mjs` exercises transaction-backed library operations with an in-memory IndexedDB adapter: concurrent page numbering, validation, unchanged versus changed revisions, original layout preservation, stale-card filtering, legacy-card compatibility and duplicate-card prevention.

The optional browser runner is `scripts/test-reading-journey.cjs`. Start a local app first. It uses Playwright, with optional `MANAN_PLAYWRIGHT` (installed module path), `MANAN_CHROMIUM` (browser executable) and `MANAN_TEST_URL` variables. With Playwright available, run:

```powershell
node scripts/test-reading-journey.cjs
```

It intercepts every `/api/` route and rejects unexpected ones. It checks the real UI, browser storage, recordings and downloads with fixture provider responses. It does not demonstrate live model quality, live Voice Agents audio quality, provider availability or real-reader outcomes. No live smoke generations are required for this change.

## Recorded verification for this change

- 152 local checks passed: 25 library/source-revision, 20 reading, 44 dubbing, 59 agent and 4 model-output checks.
- The mocked full browser journey passed: OCR validation/correction, bilingual narration, Word Lens, spoken Q&A/recall, evidence retry/recovery, saved notes/guide, two-page and two-book continuity, Dictate recording, translated audio/subtitle links, Cowork review/text download, mobile overflow and storage-quota retry without another OCR call.
- `scripts/test-reading-compatibility.cjs` passed against `npm run start -- --port 3110`: URL language pair, double-click scan guard, explicit legacy reflection restore and microphone denial before any Voice Agents start request. It uses the same optional Playwright/browser environment variables.
- TypeScript, ESLint and the normal production build passed. No temporary Next.js configuration override was used.
- UI screenshots were inspected locally using fixtures. They are test artifacts, not new public demo screenshots. No live provider generation was performed, and no commit or push was made.
