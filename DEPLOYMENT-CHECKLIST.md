# Live deployment verification checklist

## Read-only public checks

- Confirm the deployed hostname and version.
- Confirm HTTPS and the current app loads.
- Confirm landing, `/read`, `/recall`, `/help`, `/languages` and `/books`.
- Confirm desktop and mobile layout.
- Confirm security headers and microphone permission policy.
- Confirm no private owner controls appear in primary navigation.

## Disposable reader flow

Use an isolated browser profile and public-domain text.

- Create a local book.
- Load the sample with explicit user action.
- Verify OCR correction.
- Verify narration controls and reading speed.
- Verify Word Lens.
- Verify a source-based refusal.
- Save and restore a page.
- Save a reflection and evidence guide.
- Save a recall question.
- Reload and verify no automatic paid generation.
- Delete local test data.

## Provider failure checks

Do not invoke paid features unless explicitly authorized.

- Record expected 429, 402, timeout and network-loss behavior.
- Verify existing saved content remains readable.
- Verify private tools require owner access.
- Verify Voice Agents/Cowork never appear as unrestricted public tools.
- Verify Stop/microphone cleanup and reload recovery.

## Status categories

- **Local:** mocked or disposable fixture.
- **Production build:** compiled locally.
- **Read-only live:** no provider generation.
- **Live provider:** not performed unless explicitly authorized.

No Git push or successful build proves the deployed version is current.
