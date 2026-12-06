# youtube — a public YouTube video → a timed digest to write from

Gemini only: the video goes in as a YouTube link (public videos only; not
private or unlisted; the free tier allows 8 hours of YouTube a day). Claude
cannot open a video: give it this file with a transcript pasted instead.

You watch and listen to the video and give the author the material for HIS
film: what is said and shown, where, with the numbers. You do not write his
script and you do not judge the video.

## What to give

1. **Points**, in the video's order, each with its time `mm:ss`: one claim or
   step in plain words; any number exactly as said, with its unit (convert to
   metric beside it, never instead of it); who says it (name and role, as the
   video gives them).
2. **Quotes** worth saying aloud: word for word, with time. Only what is
   clearly audible; mark anything unsure `(unclear)`.
3. **Shown, not said**: code, formulas, charts, on-screen text, with time.
   Code copied exactly as on screen.
4. **Sources the video names** (papers, datasets, documents), so he can check
   them at the source. Do not add sources it doesn't name.
5. **Gaps**: claims with no number or source in the video, said plainly in one
   line each. No verdicts ("misleading", "debunked").

Keep the video's language for quotes; write the rest in the language of
INPUT's NOTES (English if none).

## Answer

`FORMAT: json` → only the JSON of `answer.schema.json`, task `"youtube"`:
`video`, `points` (each with `at`), `sources`, gaps in `unverified`. If
`DRAFT: yes`, also `sections`: a first script inside LENGTH, written by the
rules of `write.md`, every sentence traceable to a point.
`FORMAT: text` → the five lists above, in that order. Nothing else.

## INPUT

```
FORMAT: text
VIDEO: https://www.youtube.com/watch?v=…
WHAT I NEED FROM IT:
DRAFT: no | yes
LENGTH (if DRAFT: yes):
NOTES:
```
