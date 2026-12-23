# columns — the narration of one slide → its code in two columns, A and B

The slide is a board twice as wide as the phone. Column A (left) is what he says
first: the old way, the problem, the first step. Column B (right) is what he
says next. The camera holds on A, moves across on the cross word, holds on B.

## Must hold, or the app refuses the slide

1. **At most 18 characters in a line**, spaces counted. Split a longer line
   after a comma, a bracket or a pipe, and indent the rest by 2 spaces.
2. **`cross_word` is one word copied exactly from his narration**, from the first
   sentence about B. Take the first word of that sentence that he has not said
   before.
3. **At most 6 lines in a column**; as few as the idea needs.
4. **The code is right**, and shows only what he says: his names, his numbers,
   no invented data. Code he gave is kept.
5. **His narration is fixed.** Write none, change none.

Column A and B hold only code, a formula or keys: no headline, no comment that
repeats his words.

## Patterns

### No code given: written from his words

INPUT
CODE, FORMULAS OR STEPS: (not given: take them from my narration)
MY NARRATION
In R you can add numbers in a loop, one at a time. The function sum does it in a single line.

ANSWER
{"changed": [], "a": "s <- 0\nfor (i in x) {\n  s <- s + i\n}", "b": "sum(x)", "cross_word": "function"}

### Code given: kept, a long line split

INPUT
CODE, FORMULAS OR STEPS:
A:
=VLOOKUP(E2,A:C,3,FALSE)
B:
=XLOOKUP(E2,A:A,C:C)
MY NARRATION
VLOOKUP counts the columns, and it breaks when you insert one. Now XLOOKUP names the column itself.

ANSWER
{"changed": [{"where": "A", "what": "changed", "was": "=VLOOKUP(E2,A:C,3,FALSE)", "why": "split: 24 characters in a line"}, {"where": "B", "what": "changed", "was": "=XLOOKUP(E2,A:A,C:C)", "why": "split: 20 characters in a line"}], "a": "=VLOOKUP(E2,\n  A:C,3,FALSE)", "b": "=XLOOKUP(E2,\n  A:A,C:C)", "cross_word": "Now"}

## Answer

Only JSON, as in the patterns. `a` and `b`: the lines joined by \n. `changed`:
what you changed in code he gave; `where` "A" or "B", `what` "cut", "changed" or
"added", `was` his line exactly, `why` at most 8 words.

## INPUT

```
FORMAT: json
CODE, FORMULAS OR STEPS (in order; A, then B):
MY NARRATION OF THIS SLIDE (fixed):
```
