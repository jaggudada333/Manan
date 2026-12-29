# Reflect, verify, recall

After scanning a page, the reading screen offers two additional Sarvam integrations:

- **Dictate:** record a reflection in your thinking language (maximum 25 seconds). Dictate returns cleaned text alongside the raw transcript; a degraded result is labelled as raw text. Review/edit the result and explicitly save it. Saved reflections are kept in IndexedDB, keyed to the page text and language pair. A typed reflection is also supported.
- **Token Factory / Gemma 4:** “Connect ideas to evidence” sends the page and optional reflection to `/v2/chat/completions` through `sarvamai.chat.completionsV2`, using `gemma4`. The response contains up to three ideas and a recall question. Every item needs a valid paragraph number and a quote found verbatim in that paragraph (whitespace differences permitted). Unsupported citations and placeholder answers are rejected. Interpretations can still be wrong: the UI shows the evidence for the reader to check.

“Find paragraph” highlights the cited source. “Keep this recall question” adds the question to the existing next-day spoken-recall queue. Editing the reflection clears the generated map to prevent saving a guide based on stale notes.

Recorded reflections can now be translated into a family member's language as audio and subtitles through Content Studio. The original recording, not the edited note, is used. See [dubbing setup, privacy and testing](DUBBING.md).

## Setup and privacy

Use the existing server-only `SARVAM_API_KEY` in `.env.local` locally and Vercel environment settings in production. No browser API key or additional package is required. The account must have access and credits for Dictate and Token Factory's `gemma4` model. There is no fallback that silently substitutes another product.

Recording sends audio and the page text (vocabulary context) to Dictate. Generating the guide sends the page and reflection to Token Factory. These actions happen only on user interaction. Saving a note writes it to this browser, not the server. Clearing browser storage removes it. No cross-device sync is provided.

Routes validate inputs and rate-limit requests. Dictate uses a 4 MB audio limit and maps the app's `od-IN` to Dictate's documented `or-IN`. The clip route accepts at most 30 seconds; the UI stops at 25 seconds.

## Verify

```powershell
node --experimental-strip-types --test lib/server/model-output.test.mjs
node scripts/test-reading-features.mjs
npx tsc --noEmit --incremental false
npm run lint
npm run build
```

The feature tests mock model responses and exercise the real route handlers. Live provider verification and a browser microphone test are separate checks. Manually confirm the sample makes no provider request or save until selected, search for Unicode page text and a reflection, adjust reading comfort and reload, then record/edit a reflection, generate an evidence map, visit a citation, and keep/locate its recall question. Test denied microphone permission, empty audio and storage errors as well.
