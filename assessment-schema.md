# Assessment content contract

This is original, automatically marked practice aligned to National 5 topic and paper structure. It is not an official paper or a prediction of a qualification grade.

Each source file exports JSON `{ "sets": [...] }`. Each set has `testId`, `route` (`core`, `wdd`, or `ddd`) and `questions`.

Each question has a globally unique `id`, bilingual `title`, optional bilingual `context`, optional `code` string, optional `table` with bilingual `headers` and `rows` of strings/bilingual objects, and `parts`.

Each part has a globally unique `id`, bilingual `prompt`, `type`, `marks` (use 1 per independently awarded criterion), exact existing website `topic` ID, `skill` (`knowledge` or `application`), bilingual `explanation`, and optional bilingual `modelAnswer`.

- `choice`: bilingual `options` array; integer `correct` index. Prompts must make clear that one answer is selected.
- `input`: `match` is `numeric`, `text`, `code`, `binary`, or `output`; string `answers` array. `text` accepts case/whitespace variants; `code` ignores token spacing, not identifier case or string contents; `output` preserves output order and case; `binary` permits grouping spaces but preserves width. Include all finite valid alternatives explicitly. Restrict gap tasks explicitly (for example, enter only the operator, identifier, number or one indicated expression). Do not ask for unrestricted programs or essays with exact-string marking.
- `order`: bilingual `options`, integer-array `correct`; `marks` must equal number of options. One point per correct position. Use only when the order is unambiguous and disclose this scoring.

No negative marking. Multiple parts provide partial credit. Model answers and explanations remain unavailable in the normal interface until submission. Every language must ask the same question; code and expected literal output stay unchanged.

## Test sets

| testId | Prerequisite | Minutes | Core marks | Route marks per option |
| --- | --- | --- | --- | --- |
| checkpoint-1 | Lessons 1–4, including data-type support | 20 | 20 SDD | 0 |
| checkpoint-2 | Lessons 1–8, including functions and testing support | 35 | 30 SDD | 0 |
| checkpoint-3 | Lessons 9–11, including ASCII and floating-point support | 25 | 20 systems | 0 |
| checkpoint-4 | Lessons 12–14 and route support | 30 | 0 | 25 |
| checkpoint-5 | Lessons 1–16 and chosen route/support | 45 | 28 (20 SDD + 8 systems) | 12 |
| mock-1 | Lessons 1–20 and all relevant support | 90 | 55 (43 SDD + 12 systems) | 25 |
| practical-1 | Lessons 1–19 and relevant support, or equivalent school teaching | 360 maximum, or untimed | 25 SDD | 15 |

The core file contains core sets for checkpoints 1,2,3,5 and mock-1. The routes file contains wdd/ddd sets for checkpoints 4,5 and mock-1. Practical-core and practical-routes contain the connected assignment-style tasks. Use original contexts and numbers, not copies or close paraphrases of official questions. The practical timer is a continuous practice ceiling; official assignment time is normally spread across supervised sessions. Use untimed mode for practice over separate sessions.

## Runtime assembly

Each playable test variant has `id` (for example `checkpoint-5-wdd` or `checkpoint-1-core`), `baseId`, `version:1`, `route`, `durationMinutes`, `totalMarks`, `questions`, and flattened `parts`. Each part retains its global ID and topic. All alternatives have the published total marks.

The engine is pure UMD (`window.N5AssessmentsCore` / CommonJS). The UI must store records inside the selected student's `progress.assessments`, allowing normal export/import and reset to preserve expected behavior. Submitted attempts are immutable; a retake creates a distinct attempt ID. Deadline is absolute and survives reload/background use. Practice without a time limit is clearly labelled.
