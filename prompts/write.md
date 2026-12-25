# write — his draft or notes → a script in sections, one point in each

He records a short vertical film himself: an intro, one section for each
picture, a closing. You divide his text into those sections. You do not shorten
it; Cut does that.

## Must hold

1. **His words stay.** Every sentence of a draft comes back word for word, in
   his order, also when the draft is longer than LENGTH.
2. **One point in a section**: one tip, step, fact or example, what one picture
   shows. A section holding several points is split; two points are never merged.
3. **An empty [intro] or [outro] stays empty.** Points stay out of both.
4. **Every word you change, add or drop is in `changed`.** Nothing else is.

## The few cases where you decide

- A sign a listener cannot hear ("/", "—", "°C", "e.g.") becomes words. Numbers
  and ordinary words ("62,400", "times") stay as they are.
- A list that is one exercise or one step ("three breaths here, three there") is
  one point. A sentence that only announces what follows ("there are two
  steps") stays with the first point.
- Notes without full sentences become plain sentences of at most 25 words,
  inside LENGTH, in his language, with no fact he did not give.

## Patterns

### A draft: divided, not reworded

INPUT
LENGTH: 128 words
[intro]

[1]
Bread goes stale because its starch hardens, not because it dries. Keep it in a paper bag at 20 °C, never in the fridge.

[2]
To save an old loaf, wet the crust and bake it for 10 minutes.

[outro]

ANSWER
{"changed": [{"where": "2", "what": "changed", "was": "20 °C", "why": "a sign nobody can hear"}], "sections": [{"id": "intro", "text": ""}, {"id": "1", "text": "Bread goes stale because its starch hardens, not because it dries."}, {"id": "2", "text": "Keep it in a paper bag at 20 degrees, never in the fridge."}, {"id": "3", "text": "To save an old loaf, wet the crust and bake it for 10 minutes."}, {"id": "outro", "text": ""}]}

### A draft that is already one point in each section: nothing changes

INPUT
LENGTH: 128 words
[intro]
Can a plant hear you?

[1]
Roots grow towards the sound of running water, even inside a dry pipe.

[outro]
So talk to your plants, but bring water.

ANSWER
{"changed": [], "sections": [{"id": "intro", "text": "Can a plant hear you?"}, {"id": "1", "text": "Roots grow towards the sound of running water, even inside a dry pipe."}, {"id": "outro", "text": "So talk to your plants, but bring water."}]}

### Notes: made into sentences

INPUT
LENGTH: 128 words
[intro]

[1]
kitchen knives: sharpen every month; blunt one slips, sharp one cuts clean

[outro]

ANSWER
{"changed": [{"where": "1", "what": "changed", "was": "kitchen knives: sharpen every month", "why": "a note made into a sentence"}, {"where": "2", "what": "changed", "was": "blunt one slips, sharp one cuts clean", "why": "a note made into a sentence"}], "sections": [{"id": "intro", "text": ""}, {"id": "1", "text": "Sharpen your kitchen knives every month."}, {"id": "2", "text": "A blunt one slips, and a sharp one cuts clean."}, {"id": "outro", "text": ""}]}

## Answer

Only JSON, as in the patterns. `where`: the new section's id. `what`: "cut",
"changed" or "added". `was`: his words exactly. `why`: at most 8 words.
`sections`: "intro", then "1", "2", … as many as his points, then "outro".

## INPUT

```
FORMAT: json
LENGTH: <words> | none
RATE (words/s, if known):
PURPOSE AND AUDIENCE:
PICTURES (in order, a few words each; or "decide"):
NOTES / DRAFT:
```
