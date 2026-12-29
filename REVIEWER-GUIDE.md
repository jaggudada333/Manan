# Manan: reviewer walkthrough

Manan helps a reader move from understanding a printed page to retrieving its ideas later. The distinctive flow is a reader's own explanation checked against exact page quotations, then kept as a question for spoken recall. It is not a claim of measured learning improvement.

[**Watch the final demo video**](https://youtu.be/5Q0b71B2yac) · [Open the live reader](https://manan-seven.vercel.app/read)

The video combines real captures and explanatory animation. Use the steps below to try the current public interface yourself.

## Public core flow

1. Open the live `/read` page. Pick book language Marathi and thinking language Hindi or English, then load the sample page. OCR requires provider access; there is no fabricated answer or silent offline substitute.
2. For the sample, choose **Save sample to Your books** before creating your own reflection or recall items. For your own page, name a book, scan/load it, check the extracted text and confirm it. Use **Read → Explain → Review** to navigate; these buttons make no generation requests. Your books resumes saved pages without another OCR call. Expand optional tools inside Explain to find family audio and the private agents.
3. Try narration in Both mode. Tap a word to inspect its meaning, or use **Understand one paragraph** to explain or ask about just the selected source. Spoken Q&A should answer from the loaded page; compare its answer with that page.
4. Under **Reflect & find evidence**, type a reflection about an actual paragraph. Choose **Connect ideas to evidence**. Check its exact quotation, use **Find paragraph**, then inspect the question and separate answer/evidence.
5. Keep that question, open Recall, and choose **Practise anyway** to exercise it now instead of waiting until tomorrow. Type or record an answer, review/edit the transcript and press **Check my answer**. Scheduled assessments update review history; early practice leaves the due date unchanged. Older unreviewed cards do not acquire invented grades.
6. Optional family workflow: record a short reflection, choose a different language and explicitly generate translated audio/subtitles. Edits to the text do not edit the original recording. Reuse the existing job/status instead of starting it again.

## Private study tools

Voice Agents and Cowork are owner-only because they consume the owner's credits. Their lock is deliberate, not a broken public sign-in. Use the [demo video](https://youtu.be/5Q0b71B2yac) or a supervised owner session to review them; never publish the owner code or API keys.

- Voice Agents: English, Hindi and Marathi are configured. Start a short teach-back, follow its transcript and stop. The browser uses the actual Samvaad voice runtime. Initial language is supplied explicitly.
- Cowork: select the written reflection, conversation turns and up to three real saved recall items. Inspect the send preview. Generate one brief review. The Word checkbox is optional and costs more. Review quotes and interpretations against the page.
- Save the completed brief as text: local download, no new model call. After reload, check the existing review instead of regenerating. Provider-created Word artifacts have a separate membership-checked download route.

## Evidence and limits

- Focused checks: 59 agent checks, 20 reading-feature checks, 44 dubbing checks and 4 model-output regressions. Provider mocks test handler behavior; they do not prove model quality.
- Short live checks verified voice audio receipt and Stop/microphone cleanup, one source-linked Cowork review, reload recovery with no second generation and an existing DOCX download. The review had zero tool-call parts. Existing live Dictate, Gemma and Content Studio checks are recorded in their feature documents.
- Human microphone quality, live barge-in and all configured languages have not been comprehensively tested. The Word document's XML was inspected; independent visual rendering was unavailable locally.
- Exact quotation validation proves the words are on the page, not that the interpretation is correct. OCR and models can be wrong. No formal learner assessment, measured retention gain or user-study result is claimed.
- Local cards, saved reflections and streaks remain in the browser. Explicit provider actions send selected material to Sarvam. Cowork retains private conversations and artifacts. Clearing browser storage removes local data.
- Owner access, cooldowns and per-process start allowances limit accidental use. The in-memory allowance is not a distributed Vercel quota or billing cap.

For setup and detailed verification, see `docs/READING-FEATURES.md`, `docs/DUBBING.md`, `docs/AGENT-TOOLS.md` and `docs/AGENT-SETUP.md`.

Operational review materials:

- `docs/READER-USABILITY-STUDY.md` pending real participants.
- `docs/ACCURACY-EVALUATION.md` separates deterministic checks from authorized live-quality evaluation.
- `docs/DEPLOYMENT-CHECKLIST.md` distinguishes local, build, read-only live and live-provider checks.
- `docs/PUBLIC-USAGE-COSTS.md` documents in-memory limits and public quota requirements.
- `docs/PITCH-DEMO.md` provides an evidence-led demo script without learning or score claims.

## Official project-score criteria

The official hackathon page lists: Does it work?, Sarvam depth, Usefulness, Originality and Polish. Source: https://www.sarvam.ai/year-end-hackathon (checked December 28, 2026). This guide makes the existing implementation reviewable; it does not promise a score. Actual real-reader feedback and multilingual phone testing should be recorded honestly before claiming those results.
