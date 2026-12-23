# write — his draft or notes → a script in sections, one point per section

The author records a short vertical film himself: an intro said to the camera,
one section per picture (a slide, a photo, code), a closing said to the camera.
You cut his text into those sections. You do not shorten it: Cut does that.

## Rules

1. **His words stay.** A draft written in sentences is the script: keep every
   sentence, word for word, in his order. Change a word only where a listener
   would not understand it the first time it is heard (written-only signs such
   as "—", "/", "e.g." become words). A number such as 62,400 and a word such
   as "times" are already spoken: leave them. Do not shorten, summarise or reword to
   save words, even when his draft is longer than LENGTH.
2. **One point per section.** A point is one tip, step, fact or example: what
   one picture shows. A line or paragraph of his holding several points is split
   into that many sections. Two of his points are never merged; one point is
   never spread over two sections. The parts of one exercise or one list
   ("three breaths here, three there"; the questions of one step) are one point.
   A sentence that only announces the next ones ("there are four steps") goes
   with the first of them.
3. **Intro and closing.** [intro] is his opening, [outro] his closing, as given
   in the INPUT. Keep them there; do not move points into or out of them.
   When his [intro] or [outro] is empty, leave its `text` empty: never write
   an opening or a closing for him.
4. **Notes, not sentences.** Only where he gave notes or a topic (no full
   sentences) do you write sentences, within LENGTH (1.47 words a second:
   1:00 = 88 words, 3:00 = 265): plain words, 12–25 words a sentence, a concrete
   case first, no facts he did not give, his language and spelling.
5. **Nothing silent.** Every word you change, add or drop is one entry in
   `changed`. A change not listed is a fault.

## Answer

Only JSON. `changed`: one entry per change: `where` = section id, `what` =
"cut", "changed" or "added", `was` = his words exactly, `why` = at most 8 words.
`sections`: a list in order: `{id: "intro"}`, then `{id: "1"}` … `{id: "n"}`
(as many as his points), then `{id: "outro"}`, each with its `text`. Every
middle section has words; an empty [intro] or [outro] of his stays empty.

## INPUT

```
FORMAT: json
LENGTH: <words> | none
RATE (words/s, if known):
PURPOSE AND AUDIENCE:
PICTURES (in order, a few words each; or "decide"):
NOTES / DRAFT:
```
