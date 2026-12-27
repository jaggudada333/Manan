# Share a reading reflection across languages

After loading a page, record a short reflection in **Reflect and connect**. Review the original recording, choose your family's language, and click **Create translated audio + subtitles**. The original spoken reflection is dubbed; edits to its written Dictate transcript do not alter the audio.

This is a real Content Studio integration, using the existing server-only `SARVAM_API_KEY`. It does not clone the reader's voice: the job uses the preset `ishita` voice, one speaker, one target language, normal pace, and `editor_flow: false`. Only audio and SRT subtitles are requested. The existing app language choices are supported; Odia maps to the dubbing service's `or-IN` code.

The browser converts MediaRecorder audio into mono, 16 kHz PCM16 WAV. The server validates the WAV header and its actual sample duration (1–26 seconds, accommodating the 25-second recorder limit). It creates a job, uploads the bytes to the provider-issued storage URL, then starts processing. The API key is never sent to that storage URL. Upload destinations are restricted to documented Azure blob hosts and the exact S3 bucket returned in live verification, with redirects disabled.

`POST /api/dub` allows 2 requests per minute per address. `POST /api/dub/status` allows 30. These limits are per server process, like the existing routes, and are not distributed quotas. Production public access needs a shared quota/authentication layer to enforce account-wide spending limits.

Status requests require a server-signed 24-hour job receipt, rather than accepting arbitrary job IDs. `DUBBING_TOKEN_SECRET` is an optional dedicated server secret; without it, the existing API key signs receipts with a separate domain prefix. Rotating the signing key invalidates outstanding receipts. Treat receipts and signed download URLs as private bearer links. Status replies use `Cache-Control: no-store`.

The receipt is kept in session storage for this page and language pair. The original recording remains in browser memory and is lost on reload. To revisit a job in the same tab after reload, load the same page and languages. Automatic checks stop after about one minute; **Check status / refresh links** continues checking without creating a second paid job. A finished pipeline is not sufficient: each audio/subtitle export must be completed and not stale before its link appears. Signed links expire; refresh them using the status button. No file is automatically sent to family.

Review translated audio/subtitles before sharing. Preset voice, timing and translation can differ from the source. Provider retention and billing apply to the uploaded audio. This does not count as Voice Agents or Cowork usage.

## Verification

```powershell
node scripts/test-dubbing.mjs
node scripts/test-reading-features.mjs
node --experimental-strip-types --test lib/server/model-output.test.mjs
npx tsc --noEmit --incremental false
npm run lint
npm run build
```

The 44 dubbing checks exercise actual handlers with mocked provider/upload responses: WAV validation, language mapping, limits on duration, signed receipts, upload restrictions, no key on storage requests, no start after failed upload, export readiness, stale/wrong-language results, and safe errors. A separate live five-second Hindi-to-Marathi test verified create, upload, start, progress and both completed exports with the configured key. A production-browser test used fixed OCR text, real microphone capture from a speech fixture, real Dictate and Content Studio calls, downloaded and checked the WAV/SRT exports, restored the job after reload without a second generation, and checked mobile overflow and browser errors. This checks integration behavior, not comprehensive translation quality across languages. Managed Agents returned HTTP 200 for a read-only agent listing; this alone does not establish a Cowork integration or hackathon eligibility.

## Remaining products

Voice Agents requires an actual agent plus organisation/workspace identifiers and an embed/deployment configuration from **Indus → Voice Agents → Deploy with code**. The model API key alone does not identify which agent to launch. Do not put a production key in the browser or substitute an STT→chat→TTS chain and call it this product.

Cowork is a separate workspace experience. Its relationship to Managed Agents and the hackathon's product category needs confirmation from the organizer before claiming points. No Cowork or Voice Agents integration is claimed in this repository.
