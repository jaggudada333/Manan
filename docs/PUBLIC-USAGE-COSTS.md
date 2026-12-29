# Public usage and cost controls

## Implemented controls

- Per-address in-memory limits exist in `lib/server/sarvam.ts`.
- Paid API routes use bucket-specific limits.
- Private Voice Agents/Cowork require owner access and have owner daily/start cooldown checks.
- Refund or credit exhaustion responses map to actionable errors.
- OCR, dubbing and agent result flows provide recovery paths.
- The core reading loop does not require private unlock.

These process-memory counters are not distributed quotas, billing caps or durable abuse prevention on multiple server instances.

## Safe behavior rules

- Disable regeneration while a request is busy.
- Do not restart paid jobs after reload.
- Check existing dubbing and Cowork jobs before starting another.
- Stop obsolete playback and release microphone resources.
- Keep provider failures separate from local reading data.
- Never log page text, reflections, recordings or signed links.

## Production requirement

Before public paid traffic, provision a concrete shared quota store and billing/credit measurement system. The implementation should expose a tested quota adapter interface, not treat server memory as a distributed limit. Preserve private access until safeguards exist.

No payments or pricing are implemented. Record actual provider invoice/usage exports per action to estimate cost. Do not invent prices or savings.
