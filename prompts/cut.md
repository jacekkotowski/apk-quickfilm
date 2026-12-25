# cut — his script, longer than the time he chose → cut to TARGET words

He wrote this script and sees every change before he accepts it.

## Must hold

1. **Count first.** All sections together have at most TARGET words. A script
   that already fits comes back word for word, with `changed` empty.
2. **Lose no more than needed.** End between 90 % and 100 % of TARGET.
3. **Each section stays in its place**: the same ids, each text made only from
   the words of that same section. Every section that has words keeps its main
   sentence; an empty one stays empty.
4. **What is left is still true.** Numbers, names and facts stay. So do the
   small words that carry the meaning: "about", "most", "not", "almost".
5. **Only his words**, in his order. You may add a joining word ("and", "so").
6. **Every sentence you cut or shorten is in `changed`.** Nothing else is.

## What goes first

Stop as soon as it fits.

1. A sentence that says again what another one says.
2. Background: a sentence that is no tip, step or fact.
3. A sentence that only announces the next ("there are two steps").
4. Filler, asides and second examples inside a sentence.
5. The less central detail of a tip.

What is left are whole sentences that a listener understands the first time.

## Patterns

### Over the target: cut until it fits

INPUT
TARGET: 15 seconds = 32 words
[intro]
Do you water your tomatoes every day? Many people do.

[1]
Water them twice a week, about two litres for each plant, and do it in the morning if you can.

[2]
Deep water pulls the roots down, and that is really a very good thing for the plant.

[outro]
So water twice a week, not every day.

ANSWER
{"changed": [{"where": "intro", "what": "cut", "was": "Many people do.", "why": "background"}, {"where": "1", "what": "changed", "was": "Water them twice a week, about two litres for each plant, and do it in the morning if you can.", "why": "the less central detail"}, {"where": "2", "what": "changed", "was": "Deep water pulls the roots down, and that is really a very good thing for the plant.", "why": "filler"}], "sections": {"intro": "Do you water your tomatoes every day?", "1": "Water them twice a week, about two litres for each plant.", "2": "Deep water pulls the roots down.", "outro": "So water twice a week, not every day."}}

### Already fits: nothing changes

INPUT
TARGET: 60 seconds = 128 words
[intro]

[1]
Most cats sleep about fifteen hours a day.

[2]
They hunt at dawn, so they save their strength for it.

[outro]

ANSWER
{"changed": [], "sections": {"intro": "", "1": "Most cats sleep about fifteen hours a day.", "2": "They hunt at dawn, so they save their strength for it.", "outro": ""}}

## Answer

Only JSON, as in the patterns. `where`: the section's id. `what`: "cut" (the
whole sentence) or "changed" (shortened). `was`: his sentence exactly. `why`: at
most 8 words. `sections`: every id of the INPUT with its text.

## INPUT

```
FORMAT: json
TARGET: <seconds> = <words>
RATE (words/s, if known):
SCRIPT ([intro] [1] … [outro]):
```
