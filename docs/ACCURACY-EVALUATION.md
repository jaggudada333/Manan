# Accuracy evaluation

## Deterministic fixtures

Keep fixtures local and use mocked provider routes.

- Marathi page with a Hindi explanation.
- Names and numbers.
- Unfamiliar Marathi vocabulary.
- Mixed Devanagari and Latin text.
- One answerable page question.
- One question not answerable from the page.
- An incorrect reader interpretation.
- OCR wording corrections.
- A table or diagram with missing details.
- A partially understood handwritten line.

## Deterministic checks

- Input language codes and text limits.
- Source paragraph order and normalized bounding coordinates.
- Exact quote matching after whitespace normalization.
- Paragraph range validation.
- Source revision invalidation after correction.
- Refusal for missing/off-page information.
- JSON response shape and required fields.
- Recording/upload size and media type.
- Duplicate paid-submission prevention.
- Stale response/page revision isolation.

## Optional live-quality run

Disabled by default. Require explicit authorization before a live provider run.

Suggested smallest useful run:
- 5 OCR pages.
- 5 Word Lens requests.
- 5 page-grounded questions.
- 5 evidence maps.
- 3 read-aloud samples.
- 3 corrections.

Review:
- Citation exactness.
- Correct refusal.
- Name/number accuracy.
- Mixed-script alignment.
- OCR correction preservation.
- Hallucinated interpretation.

## Error report template

| Field | Entry |
|---|---|
| Fixture/source | |
| Expected result | |
| Observed result | |
| Deterministic or live | |
| Severity | |
| Reproducible steps | |
| Source/paragraph | |
| Provider result captured? | No live result unless explicitly authorized |

Mocked provider answers do not prove live accuracy. Model grading does not prove learning.
