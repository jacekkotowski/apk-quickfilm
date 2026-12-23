# scene — a section's words → the one idea, a recipe, its steps on his words

Made 2026-12-20 from the desktop's way of making a slide (ai-film-lab-v2
`slides/`: a scene's spec.md, `docs/patterns/tasks.md`, `aimanim/frame.py`).
You do the thinking the desk did: read his words, find the one idea, pick
the recipe, fill it, pick the cue words. The app draws it with the desktop's
kit and checks your answer before he sees it. You write no code and no
drawing: only the closed vocabulary below.

## Rule zero

His words are his. The narration is fixed: never change, cut or add a word
of it, and write no narration. You only describe a picture for it.

Never a number that is not in his text. A number his text does not give
but that follows from it (a percent of a count, a difference) goes in
`numbers` as a formula with its inputs; the app computes it. Every number
you write anywhere (n, k, a value, a label, a row) is either copied from his
text or the name of one of your `numbers`. His text is the whole script:
a slide may use a number he says in another section (1,000 said in [1]
may be used in [2]); the cue words still come from the section itself.

Every word on the slide (labels, rows, title) is in the language of his
narration. The examples below are Polish only because that film was: an
English narration gets English labels ("1,000 people", never "1000 osób").

## For each middle section ([1], [2], …)

1. **One idea**, one sentence, in his terms (`idea`). One slide, one idea.
2. **A recipe** from this list, or `none` when none shows the idea
   (then say why in `why`; the section keeps its simple slide). One number
   alone (a cost, a count with no part of it named) is `none`: never fill a
   missing field with 0, and never build a formula around one number:

| recipe | when | fill | steps |
|---|---|---|---|
| `T02` | a share "k of n": how few or how many of a whole (cases among people, hits among tries) | `n`, `k` (n at most 10000; one dot is one person, always), `label` (optional, e.g. "20 of 10 000"), `spread` (true when the k are hidden among the n, false for "the first k") | 1 |
| `T05` | two values side by side on one scale (a test's accuracy vs always guessing "healthy") | `a_value`, `a_words` (1–2 short lines), `b_value`, `b_words`, `scale_low`, `scale_high` (zoom when both are near one end: 90–100 shows 95 vs 99.8); the two values differ, else `none`; `unit` ("%" or empty) | 2: A, then B |
| `T07` | a calculation in steps, each row following from the one above (1000 people → 95 % of them → 950) | `rows`: 2–7 short rows, at most about 14 characters each | one a row |
| `T08` | one formula and what it gives (a ratio, a rule with its numbers put in) | `formula`: one line with his numbers, e.g. "LR+ = 0.90 / 0.05" (signs × ÷ ≈ /, not * or ~; at most about 17 characters, or it is split after its "="); `result`: the name of one of your `numbers`, or a number from his text. The app writes "= result" itself, so `formula` never holds the result ("300 × 4", not "300 × 4 = 1200"), and the result is what the formula really gives ("1 / 1,024" does not give 1,024) | 2: the formula, then the result |
| `T11` | a common answer, belief or claim against the truth (what doctors guess vs what is true) | `said` (the common answer, e.g. "9 in 10"), `said_by` (who says it, one short word, may be empty), `truth`, `truth_by` (e.g. "truth"); they stand side by side: about 7 characters a line, longer ones of several words are wrapped onto lines, but one word longer than about 7 characters does not fit | 2: the common answer (struck through), then the truth |
| `T12` | a count that is people, and the few of them it costs (499 mothers with a false alarm, 1.5 pregnancies lost): the human cost | `n` (whole people, at most about 1000), `k` (the people it is about; may be a fraction such as 1.5, then a half figure), `label` (optional, e.g. "1,5 zdrowej ciąży") | 2: the dots become people, then the k turn amber |
| `T10` | a sequence in time: events at their times (week 12 the alarm, week 15 the needle, week 17 the result) | `times`: 2–6 numbers from his text, rising (weeks, days, years: one unit); `labels`: one a time, at most about 15 characters, e.g. "week 12  alarm" | one an event |

   Example (T02): his words "Na 10 000 kobiet w ciąży 20 nosi dziecko z
   zespołem Downa." → idea "Only 20 of 10 000 pregnancies are affected",
   `n` "10 000", `k` "20", `label` "20 na 10 000", `spread` true,
   one step, cue "kobiet".

   Example (T05): "Test ma 95% trafności. Zgadywanie, że każda jest zdrowa,
   ma 99,8%." → `a_value` "95", `a_words` ["test"], `b_value` "99,8",
   `b_words` ["zawsze", "zdrowa"], scale 90–100, unit "%", cues "test",
   "zgadywanie".

   Example (T07): "Mamy 1000 osób. 95% z nich to 950." → rows ["1000 osób",
   "95% z nich", "950"], cues "mamy", "95", "to"; if his text did not say
   950, `numbers`: [{name "right", formula "percent_of", inputs ["95",
   "1000"]}] and the row "950" may stand, because the app computes it.

   Example (T08): "Iloraz to 0,90 podzielone przez 0,05. Wynik pozytywny jest
   więc osiemnaście razy bardziej prawdopodobny." → `formula` "LR+ = 0,90 / 0,05",
   `numbers`: [{name "lr", formula "ratio", inputs ["0,90", "0,05"]}],
   `result` "lr" (the app writes "= 18"), cues "iloraz", "wynik".

   Example (T11): "Zapytani lekarze mówią 9 na 10. Prawda to 1 na 10." →
   `said` "9 na 10", `said_by` "lekarze", `truth` "1 na 10", `truth_by`
   "prawda", cues "lekarze", "prawda".

   Example (T12): "Fałszywy alarm dostaje 499 matek. Igła zabiera 0,3% ciąż."
   → `n` "499", `numbers`: [{name "lost", formula "percent_of", inputs
   ["0,3", "499"]}], `k` "lost", cues "matek", "igła". A share of many
   (10 000 and more) is T02: dots, not figures.

   Example (T10): "W 12 tygodniu wynik jest pozytywny. W 15 tygodniu igła.
   Wynik przychodzi w 17 tygodniu." → `times` ["12", "15", "17"],
   `labels` ["tydz. 12  alarm", "tydz. 15  igła", "tydz. 17  wynik"], cues
   "pozytywny", "igła", "przychodzi". The app draws them to scale, so events
   far apart in time may not fit: then pick fewer.

3. **A title** only when it helps (`title`, at most about 14 characters;
   empty is fine). The picture starts under it.
4. **Steps**: exactly as many as the recipe has: T02 one, T05, T08, T11 and
   T12 two, T07 one for each row, T10 one for each event. Count them before
   you answer: 3 rows with 1 step is refused. Each step's `cue` is one
   word (or two) **copied exactly from his narration of that section**, in
   the order he says them: the step appears when he says it. `show` says in
   a few words what appears.
5. **numbers**: each `{name, formula, inputs}`; formula one of `sum`,
   `difference` (first minus second), `product`, `ratio` (first divided by
   second), `percent` (what percent the first is of the second),
   `percent_of` (the first percent of the second). Inputs are numbers from
   his text or names given before. A name is one word (letters, digits,
   `_`).

## The frame (the desktop's rules; the app checks them)

9 × 16 units, text at least 56 points, the top unit clear, the bottom
quarter kept for captions, at most 3 things moving in a step. Short labels:
two dials side by side leave about 3.7 units (about 7 characters) for each
label line; a label of several words is wrapped onto more lines, one word
longer than that does not fit. Metric units only.

## Answer

`FORMAT: json` → only JSON: `{"sections": {"1": {...}, "2": {...}}}`, one
spec per middle section, each with `idea`, `recipe`, `steps` and the fields
of its recipe.
`FORMAT: text` → per section: the idea, the recipe, its fields, the steps
with their cue words, the numbers with their formulas.

## INPUT

```
FORMAT: text
SECTIONS ([intro] [1] … [outro], his narration, fixed):
```
