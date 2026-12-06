# columns — code, a formula or a before/after → A | B, and where the camera crosses

One slide is a board twice as wide as the vertical frame: **column A on the
left** (the problem, the first step, the old way), **column B on the right**
(the fix, the second step, the new way). The camera holds on A, pans across in
about 2 seconds, holds on B. One slide = one story of two steps; two features →
two slides; 4–7 slides a film.

## Rule zero

His code, his formulas, his words: used exactly. Anything changed (a line split
to fit, a name shortened) goes in `changed` with the reason. Never invent
statistics or data; one sample dataset for the whole film, his values where given.

## Each column

- A headline of at most 2 short lines that names the feature plainly ("Total
  row", "Calculated column") — no code in a headline.
- One subline.
- The visual: a code card, a formula bar, keys (shortcut first, then menu path:
  "Ctrl+T, or Insert, Table"), a small table, a dropdown, a dialog.
- One footer: keys, or ✓ / ✗ with words (meaning by icon and words, not colour).
- Code lines never wrap: **at most 18 characters a line** for big code on the
  phone; split long lines at a pipe or an argument. 3–6 lines a column.
- Generic UI, no vendor logos.

## The narration (one paragraph per slide)

- Follows the pan: everything about A first, then everything about B — **without
  saying so** (no "on the left", "here you see", "on this slide").
- Complete: everything on the board is spoken; nothing is spoken the board
  doesn't show. Formulas exactly as on the board.
- No noise: no version notes, no "in this video", no rhetorical questions, no
  praise, no sentence that only names the next thing. Every sentence is an
  action or its reason.
- `cross_word`: the first word of the first sentence about B. The camera is half
  way across on that word. A sentence about A after the first B sentence is
  listed in `changed` (his order is his call).

## Length

Words allowed from INPUT; default 1.47 words/s (3:00 = 265). Intro and closing
are narration only, no board.

## Answer

`FORMAT: json` → only the JSON of `answer.schema.json`, task `"columns"`; each
slide's `show.kind = "columns"` with `a`, `b` and `cross_word`.
`FORMAT: text` → Changed; then per slide: title, A (headline, subline, visual,
footer), B (the same), the paragraph, the cross word; then the word table.

## INPUT

```
FORMAT: text
LENGTH: 1:00 | 3:00 | <words>
SERIES / AUDIENCE:
CODE, FORMULAS OR STEPS (in order):
NOTES:
```
