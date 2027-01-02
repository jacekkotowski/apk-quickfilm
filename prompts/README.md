# Prompts pack — the same words for Claude and Gemini

Eight tasks, one file each (scene.md added 2026-12-20, 0.40; fill.md 2026-12-26, 0.65; notes.md 2027-01-02, 0.75). Made 2026-12-06 from the skills we used
(sources named in each file). One copy: here, `apk-quickfilm/prompts/`.

write.md, cut.md, columns.md (0.57) and scene.md (0.55) follow Google's guide for Gemini 3: what must hold first, short,
then whole examples (INPUT / ANSWER, or SCRIPT / ANSWER) in the exact JSON the app's schema asks for. `tests/js/prompts_test.js`
and `scene_test.js` check that every example keeps its own rules: change an example and they run it.

| file | task | made from |
|---|---|---|
| `write.md` | notes / a topic / a draft → a script in sections, inside the word budget | write-to-fit, evidence-dense-short-presentation |
| `cut.md` | a script over its budget → drop whole sentences that say something twice | fit-to-length |
| `evidence.md` | a topic or plan → 2–3 keys, each shown as short code or a free photo | evidence-short, evidence-dense-short-presentation |
| `columns.md` | one slide's narration (and his code, if given) → its code in two columns A \| B, and the word where the camera crosses (☢️ Code) | two-column-boards, pan-boards-canvas |
| `scene.md` | a section's words → the one idea, a recipe (T02, T05, T07), its numbers as formulas and one cue word a step; the app checks and draws it (0.40, ☢️ Slides) | the desktop's spec.md, tasks.md, frame.py |
| `fill.md` | one picture's blanks and a section's text → the blanks filled with what the text says, empty when it does not (0.65, ☢️ Fill it for me; it has no INPUT block, the app adds the picture) | five real requests, corrected after each |
| `notes.md` | the finished film, his whole text and his sources → the title with one or two hashtags and the notes for YouTube (0.75, ☢️ YouTube text; no INPUT block, like fill.md; the page puts it together, `js/core/youtube.js`) |
| `youtube.md` | a public YouTube video → a timed digest to write from (Gemini only: Claude cannot open a video) | — |
| `answer.schema.json` | the answer's shape: one JSON Schema for all five | — |

## Use by hand (claude.ai or gemini.google.com)

Paste the whole file. Fill the `INPUT` block at its end. Write `FORMAT: text`
for a readable answer, `FORMAT: json` for one the app can read.

## Use from code

The app sends write, cut, columns, scene, fill and notes with its own small schemas (`Gemini.java`). For evidence and youtube the
file's text is the instruction (system prompt), with `INPUT` filled. Ask for JSON shaped by `answer.schema.json`:
- Gemini: `generationConfig.responseMimeType = "application/json"`,
  `generationConfig.responseSchema = <answer.schema.json>` (as Stash Reader's `Gemini.java`).
- Claude: the schema as a tool's `input_schema` (or structured output), one tool, forced.
The schema uses only what both accept: `type`, `properties`, `items`, `required`,
`enum`, `description`. No `$ref`, no `oneOf`, no `additionalProperties`.

## The word budget (one rule for the whole pack)

The caller gives the words allowed. When it doesn't, plan with **2.14 words/s** of the
finished film: 2,087 words in the 973.4 s of his six newest (speed 1.2 to 1.25, pauses
cut; the slowest 1.88, the fastest 2.40; measured 2026-12-24). Until QuickFilm 0.59 it was
1.47, and every one of the six would have been called too long:

| length | words |
|---|---|
| 1:00 | 128 |
| 2:00 | 257 |
| 2:30 | 321 |
| 3:00 | 385 |
| none | no limit; still no sentence that says something twice |

Split, when nothing else is said: intro 15%, the middle 55%, closing 30%
(write-to-fit, measured on Bauhaus: 37 / 116 / 63).
Changed when the pack was made: `evidence-short` planned 2.5 min ≈ 280 words
(his fast films, 1.875 w/s) and the online skill ~100 words a minute; the pack
uses the one table above. If his rate on a film is known, the caller passes it.

## The rule in every file

His words are his. Anything cut, changed or added is listed first (`changed`),
with the reason. He decides.
