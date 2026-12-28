# Private teach-back and reading reviews

These tools appear under **A conversation, then a plan** after loading a page. They reuse the configured Voice Agents and Cowork agents; they never create new agents automatically. All provider credentials remain server-only.

## Setup

Set the following in `.env.local` for development and in the deployment's server environment for production:

```dotenv
AGENT_TOOLS_ENABLED=true
MANAN_AGENT_ACCESS_CODE=choose-a-private-code-of-at-least-16-characters
SARVAM_VOICE_API_KEY=your-voice-agents-workspace-key
SARVAM_VOICE_ORG_ID=your-organisation-id
SARVAM_VOICE_WORKSPACE_ID=your-workspace-id
SARVAM_VOICE_APP_ID=your-voice-agent-id
SARVAM_COWORK_AGENT_ID=your-existing-private-cowork-agent-id
AGENT_DAILY_START_LIMIT=4
```

`SARVAM_API_KEY` is the existing general API/Cowork key. Voice Agents separately requires `SARVAM_VOICE_API_KEY` from the selected Indus workspace; there is no fallback to the general key. A missing workspace key is rejected before consuming a start allowance. `AGENT_SIGNING_SECRET` is an optional dedicated receipt-signing secret; otherwise the key signs receipts with a separate domain prefix. Never use `NEXT_PUBLIC_` for either secret or the access code. A random local access code was generated without printing it; the owner can read/change `MANAN_AGENT_ACCESS_CODE` in their own `.env.local`. No key or access code is committed to the repository.

The agent IDs and browser configuration are recorded in [AGENT-SETUP.md](AGENT-SETUP.md). Cowork's access remains **Private: only you**; Slack and public sharing are off. Website requests run server-side using the owner's API key. This is an owner-only prototype, not a public multi-user Cowork service. Keep the access code private.

## What the reader can do

- **Explain it back, out loud:** explicitly start a 90-second web voice session grounded in the current numbered page. Hindi, Marathi and English are supported. The runtime's initial language and greeting are supplied explicitly; `reader_language` alone does not select the opening language. The real Samvaad runtime is reached over a signed WebSocket URL. A same-origin AudioWorklet captures 16 kHz PCM; incoming PCM plays through Web Audio. Stop, permission denial, navigation and hiding the tab release microphone/audio resources. No phone call or campaign is created.
- **Build my next reading session:** request a brief, evidence-linked Cowork review of this page. Optionally select the written reflection, up to eight short teach-back turns and up to three saved recall items. The preview shows selected data before sending. Brief text is the default; generating an editable Word document requires a separate checkbox.
- **Review real recall history:** future recall assessments store `lastReview.level` and `lastReview.at`. Older cards without this field are reported as having no result; the schedule is never used to invent a grade. Local data is reader-provided evidence, not a verified academic assessment.
- **Resume without regenerating:** a signed receipt is stored in this tab's session storage. After a reload, check the existing review before starting a new one. Status and download actions do not start another model turn. Only files belonging to that review may be opened.

## Usage controls and limits

- Tools are off unless explicitly enabled and configured with a private owner code.
- Unlocking creates a one-hour, HttpOnly, SameSite=Strict cookie scoped to `/api/agents`. Receipts are signed, expiring and bound to that owner session. Cross-origin browser mutations are rejected.
- Default maximum: **4 new starts per UTC day per running server process**, combining voice and Cowork, plus a one-minute cooldown for each kind. Duplicate request IDs are rejected. Failed starts can consume this local allowance, deliberately avoiding automatic retries.
- This in-memory guard **is not a distributed or billing quota**: restarts and separate Vercel instances have separate counters. Owner-only access is mandatory. Configure account/provider spending controls and a durable shared quota before any public multi-user rollout.
- Voice stops after 90 seconds in the client. The configured provider agent also has a three-minute maximum. The connection timeout is 20 seconds. Muting sends silence; stopping releases the microphone.
- A page is limited to 8,000 characters, reflections to 1,800, selected recall items to three, and selected conversation text to 3,000 characters. Only selected items are sent; there is no automatic library upload.
- Cowork's saved settings cap a turn at 8,000 tokens, six model turns, six tool calls per turn and 2,500 output tokens per model response. The configured brief mode requests no tools/files. Full document generation remains a slower, explicit action and consumes more usage.
- A review stream is bounded to four minutes. Stopping the browser wait does **not** promise cancellation of Cowork's work or billing. Preserve the receipt and check the existing review instead of retrying.
- Downloads use temporary provider-signed links. Application code does not log keys, signed URLs, provider reasoning or tool arguments. Only public answer text and file metadata are forwarded to the UI.

## Implementation

| Route | Purpose |
|---|---|
| `/api/agents/access` | Check/unlock/lock private tools; no model generation |
| `/api/agents/voice/start` | Validate page/language, claim allowance and issue a short-lived lease |
| `/api/agents/voice/[...path]` | Exchange that lease for a signed runtime URL; only the configured agent and call mode are allowed |
| `/api/agents/review` | Start one private Cowork session and stream public answer text/file metadata |
| `/api/agents/review/status` | Read the existing review and its files |
| `/api/agents/review/download` | Verify artifact membership and obtain a temporary HTTPS download link |

No additional runtime dependency is needed. Voice uses the actual Samvaad WebSocket protocol with browser-native audio. The installed generic SDK's unused native audio dependency was removed; the published embed bundle lacked the documented secure session interface. The CSP permits only Sarvam's secure WebSocket subdomains in addition to existing same-origin connections.

Cowork text is AI-generated and its interpretations still need checking against the displayed page. The agent has source-only instructions, memory off, no connectors and search/schedules off; these settings must remain in place. A standalone document generated during setup was downloaded and its OOXML content checked. Its visual layout could not be independently rendered locally because LibreOffice is unavailable.

## Local verification

```powershell
node scripts/test-agent-tools.mjs
node scripts/test-reading-features.mjs
node scripts/test-dubbing.mjs
node --experimental-strip-types --test lib/server/model-output.test.mjs
npx tsc --noEmit --incremental false
npm run lint
npm run build
```

The 59 agent checks exercise the real handlers with mocked providers: owner access, origin checks, malformed input, signed/bound/expired receipts, fixed voice-agent scope, duplicate leases, cooldown/daily counters, Unicode streaming, exclusion of reasoning events, artifact membership, result recovery and actual recall-outcome storage. Mocked tests do not establish live provider behavior. Record live/browser results separately and do not claim that every language or human microphone setup has been tested.


### Recorded results

The latest 59 agent checks, TypeScript and lint passed. The other 68 checks (20 reading, 44 dubbing, 4 model-output) passed earlier. The production build passed before the authentication/routing fixes; it was not repeated against the running development server. Mocked Chromium workflows passed for access, no automatic microphone/generation, audio scheduling, Stop cleanup, selected review inputs, recovery after reload without another generation, mobile overflow and permission denial before session creation.

The earlier voice 401 was resolved by adding the separate Voice Agents workspace key. Runtime authentication returned HTTP 200. One short live Chromium session through Manan received PCM agent audio, scheduled playback and released every microphone track on Stop. The test used a recorded microphone fixture, not a human microphone; live barge-in, human audio quality and all configured languages remain unverified.

Cowork's earlier 409 was caused by sending a Cowork-created agent with `X-Panja-Origin: managed_agents`, which selects the separate versioned Managed Agents runtime. The Cowork client now omits that origin and keeps the existing `cowork_agent` and user-only scope. No replacement agent or public sharing was created. One actual brief website review passed: exact source quotations, correction of the selected morning misconception, observed count versus policy distinction, proportionate sessions and separate questions/answer key. History showed zero tool-call parts. Reload/status recovered the same result with no second generation, mobile layout had no horizontal overflow and no browser runtime errors occurred. The real download handler retrieved the previously generated DOCX (13,035 bytes) without creating a new document. DOCX visual layout remains unverified locally.
