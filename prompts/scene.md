# scene — his narration → one picture for each section, drawn by the app

The app draws the picture from your answer and refuses it when a number, a cue
word or a step count is wrong. He narrates; the picture appears step by step on
his words.

## Must hold, or the app refuses the slide

1. **Steps = the recipe's count.** T02: 1. T05, T08, T11, T12: 2. T23: 3.
   T07: one for each row. T10: one for each time. T24, T25: one for each thing.
   T21, T22: one for the start, then one for each thing.
2. **Each `cue` is copied exactly from the narration of its own section**, one
   word (or two), and each stands later in that section than the one before.
   Pick the word he says at the moment the thing should appear. A thing
   brought from an earlier section also takes a word of THIS section, never the
   word it had there: its first words will do ("And", "About", "On").
3. **Every number on the slide is in his script** (any section), or is the
   `name` of one of your `numbers`, which the app computes. Never 0 or any
   other number to fill a field.
4. **What the slide says is true and is his.** Numbers and words mean on the
   slide what they mean in his narration.
5. **The slide is in the language of his narration.**
6. **Short.** A row at most 14 characters, a time label 24, a formula 17, a word
   on T05 or T11 at most 7, a name on T21 at most 8, on T22 two lines of at
   most 9. A label on T24 or T25 has room: 2 to 5 words, up to 24 characters. Metric units.
7. **Names and titles on T21 to T25 use only words of his script** (small words
   like "no", "the", "of" are free), and names in full as he writes them. Each
   must name what the drawing shows. Cut the label out of his sentence: no other
   word for his (he says "shuts", so not "closes"), nothing shortened ("three
   times the price", not "3x price"; "6 hours", not "6h"). The app refuses it.
8. **A label read alone tells the fact**: what happens, and to what. "ice
   blocks the valve", not "Blocks" and not "Valve"; "the pipes burst", not
   "Burst" and not "Pipes". On T24 and T25 one word is never enough. The same on T05 and T11: "morning" and "evening", never "range". A number
   alone tells nothing: "1 of 5 seeds sprouts", not "1 of 5"; "2 to 4
   centimetres", not "2 to 4".

His narration is fixed: never change it, never write any.

## Choose the recipe

Ask what the section tells, in this order; take the first that fits. T02 to
T12 need numbers that mean something; a section that explains, names things or
tells what to do gets a picture of things, T21 to T25.

| the section tells | recipe |
|---|---|
| a belief, guess or claim, and what is true instead | `T11` |
| a part of a whole, "k of n" (n up to 10,000) | `T02` |
| a count of people (up to 1,000) and the few of them it costs | `T12` |
| two different values of the same kind, compared, a number said for each | `T05` |
| two to four groups or cases, and what happens to each; not every one has its number | `T25` |
| a calculation in one step, or a claim "so many times more" that his numbers give | `T08` |
| a calculation or a list growing in 2 to 7 rows | `T07` |
| the last of a series told over several sections (each day a new value) | `T07`, gathering the whole series |
| events at 2 to 6 times, in one unit | `T10` |
| a thing secured or written down as so many parts (words, pages, digits) | `T23` |
| what carries a message, goods or people between two ends, by which ways, or without what | `T21` |
| what you do, one action after another; or one thing leading to the next | `T24` |
| what goes into, is installed on, or stands on one thing | `T22` |
| a question, a feeling or a closing thought with nothing to see | `none` |

Never force numbers into T02 to T12: a number that only counts the things he
names ("two apps") is a T22 or T24. `none` only when none of them shows what he
says: that section keeps its simple slide. The other half of a pair may be in the section before: a belief in [4]
and the truth in [5] make one `T11`, for [5].

## Patterns

Each shows his script, then the whole answer for one section.

### T02: a part of a whole
`spread` true: the k are hidden among the n; false: the first k. k is less than
n: a whole crowd with no part named is one number alone, `none`. `label` says
what the k are, in his words, up to 50 characters. A share left or lost by a
later time ('a third is still there at 6 a.m.') is a `T10`, not a `T02`.

SCRIPT
[1] Out of 10,000 pregnancies only 20 carry the condition.

ANSWER
{"id": "1", "idea": "Only 20 of 10,000 are affected", "recipe": "T02", "n": "10,000", "k": "20", "label": "20 of 10,000 carry the condition", "spread": true, "steps": [{"cue": "20", "show": "the 20 among the dots"}]}

### T05: two values on one scale
Two things, one measure: two groups, two tests, before and after. The two ends
of one range ("3 to 8 hours") are not two things: tell another fact of that
section, or who stands at each end, as T24. Zoom the scale when both are near one end. Labels: 1 or 2 short lines each.

SCRIPT
[1] The test is right 95 percent of the time. Calling everyone healthy is right 99.8 percent of the time.

ANSWER
{"id": "1", "idea": "Doing nothing beats the test", "recipe": "T05", "a_value": "95", "a_words": ["test"], "b_value": "99.8", "b_words": ["all", "healthy"], "scale_low": "90", "scale_high": "100", "unit": "%", "steps": [{"cue": "95", "show": "the test's dial"}, {"cue": "healthy", "show": "the dial of doing nothing"}]}

### T07: a calculation, a row at a time
A row for each thing THIS section says, no row for a number said only before:
put that number inside a row ("5 % of 1,200").

SCRIPT
[1] The clinic tests 1,200 people.
[2] An alarm comes for 5 percent of them, which makes 60 people.

ANSWER
{"id": "2", "idea": "5 percent of 1,200 is 60 alarms", "recipe": "T07", "rows": ["5 % of 1,200", "60 alarms"], "steps": [{"cue": "5", "show": "the share"}, {"cue": "60", "show": "the alarms"}]}

### T07: the end of a series gathers it
The rows come from the sections before; all the cues from this one. In [3]
below "Monday" is not said, so Monday's row comes on "Sunday".

SCRIPT
[1] On Monday I ran 2 kilometres.
[2] On Friday I ran 4 kilometres.
[3] And on Sunday I managed 9 kilometres without a stop.

ANSWER
{"id": "3", "idea": "From 2 to 9 kilometres in a week", "recipe": "T07", "rows": ["Mon  2 km", "Fri  4 km", "Sun  9 km"], "steps": [{"cue": "Sunday", "show": "Monday's run"}, {"cue": "managed", "show": "Friday's run"}, {"cue": "9", "show": "Sunday's run"}]}

### T08: a formula and its result
`formula` never holds the result: the app writes "= 45" itself. `result` is the
name of the number you compute, so it is always true. Signs × ÷ /.

SCRIPT
[1] The stall cost 200 euros.
[2] In one summer it sold cakes for 9,000 euros.
[3] So it earned its price back forty-five times.

ANSWER
{"id": "3", "idea": "The stall paid for itself 45 times", "recipe": "T08", "numbers": [{"name": "times", "formula": "ratio", "inputs": ["9,000", "200"]}], "formula": "9,000 / 200", "result": "times", "steps": [{"cue": "earned", "show": "the division"}, {"cue": "forty-five", "show": "the result"}]}

### T11: a belief against the truth
`said` is struck through when the truth appears beside it.

SCRIPT
[1] Doctors who were asked said 9 in 10.
[2] The truth is 1 in 10.

ANSWER
{"id": "2", "idea": "Doctors guess far too high", "recipe": "T11", "said": "9 in 10", "said_by": "doctors", "truth": "1 in 10", "truth_by": "truth", "steps": [{"cue": "truth", "show": "the doctors' guess"}, {"cue": "1", "show": "the truth"}]}

### T12: a count becomes people

SCRIPT
[1] The false alarm reaches 499 mothers. The needle then takes 0.3 percent of the pregnancies.

ANSWER
{"id": "1", "idea": "The false alarms cost lives", "recipe": "T12", "numbers": [{"name": "lost", "formula": "percent_of", "inputs": ["0.3", "499"]}], "n": "499", "k": "lost", "steps": [{"cue": "mothers", "show": "499 figures"}, {"cue": "needle", "show": "the lost ones turn amber"}]}

### T10: times of the day
Write a.m. and p.m. in `times`; the next day is understood. A label says what is
true at that time: 2 to 5 words, it stands under the time.

SCRIPT
[1] Snow falls at 8 p.m. A third of it is still on the road at 6 a.m.

ANSWER
{"id": "1", "idea": "A third of the snow lasts the night", "recipe": "T10", "times": ["8 p.m.", "6 a.m."], "labels": ["8 p.m. snow falls", "6 a.m. a third is still there"], "steps": [{"cue": "falls", "show": "the evening snow"}, {"cue": "third", "show": "what is left in the morning"}]}

### T10: events in time, drawn to scale (a Polish script: a Polish slide)

SCRIPT
[1] W 12 tygodniu wynik jest pozytywny. W 15 tygodniu igła. Wynik przychodzi w 17 tygodniu.

ANSWER
{"id": "1", "idea": "Pięć tygodni czekania", "recipe": "T10", "times": ["12", "15", "17"], "labels": ["12  alarm", "15  igła", "17  wynik"], "steps": [{"cue": "pozytywny", "show": "alarm"}, {"cue": "igła", "show": "igła"}, {"cue": "przychodzi", "show": "wynik"}]}

### T21: two ends and the ways between them
`from`, `to`: the two ends, `person` and `person` unless he names others.
`things`: the ways, 1 to 4. `off` true crosses one out: what he says it does
without, what is not needed or not allowed; when he says it, show it, last.

SCRIPT
[1] The nurse reaches the doctors by phone or by laptop. Nothing goes on paper.

ANSWER
{"id": "1", "idea": "The ward works without paper", "recipe": "T21", "title": "The nurse", "from": "person", "to": "group", "things": [{"thing": "phone", "label": "phone"}, {"thing": "laptop", "label": "laptop"}, {"thing": "paper", "label": "no paper", "off": true}], "steps": [{"cue": "nurse", "show": "the nurse and the doctors"}, {"cue": "phone", "show": "the way by phone"}, {"cue": "laptop", "show": "the way by laptop"}, {"cue": "paper", "show": "the paper, crossed out"}]}

### T22: things in one place
`holder`: phone, paper or house; anything else is not a T22. `things`: 1 to 3.

SCRIPT
[1] Before winter the cabin needs two things: a smoke alarm and a first aid box.

ANSWER
{"id": "1", "idea": "Two things make the cabin safe", "recipe": "T22", "title": "Before winter", "holder": "house", "things": [{"thing": "warning", "label": "smoke alarm"}, {"thing": "heart", "label": "first aid"}], "steps": [{"cue": "cabin", "show": "the empty cabin"}, {"cue": "smoke", "show": "the alarm"}, {"cue": "first", "show": "the box"}]}

### T23: one thing, its numbered parts, and where they are kept
`from`: the thing. `parts`: how many, 2 to 24. `holder`: where they end. All
three are needed.

SCRIPT
[1] The bank gives you a card with eight digits. Learn them, and lock the card away.

ANSWER
{"id": "1", "idea": "Eight digits open the account", "recipe": "T23", "title": "Eight digits", "from": "key", "parts": "8", "holder": "safe", "steps": [{"cue": "card", "show": "the key"}, {"cue": "eight", "show": "eight numbered cards"}, {"cue": "lock", "show": "the safe"}]}

### T24: one thing after another
`things`: 2 to 5, in his order; the last one is what comes of it. A label is
his action with its thing, two to four words, not a sentence.

SCRIPT
[1] Charge the lamp, hang it at the gate and switch it on at dusk. Your neighbours will find the way.

ANSWER
{"id": "1", "idea": "Three moves and the neighbours find you", "recipe": "T24", "things": [{"thing": "power", "label": "charge the lamp"}, {"thing": "place", "label": "hang it at the gate"}, {"thing": "idea", "label": "switch it on at dusk"}, {"thing": "group", "label": "neighbours find the way"}], "steps": [{"cue": "Charge", "show": "charging"}, {"cue": "gate", "show": "the gate"}, {"cue": "dusk", "show": "the lamp on"}, {"cue": "find", "show": "the neighbours"}]}

### T25: two to four cases side by side
Things that do not follow from each other: here it does this, there it does
that. "hardly", "barely", "not at all" is no number, so never a dial at 0. A
label: which case, and what happens there.

SCRIPT
[1] Salt clears 2 to 4 centimetres of snow on a mild day, and hardly any in hard frost.

ANSWER
{"id": "1", "idea": "Salt works on a mild day, not in hard frost", "recipe": "T25", "things": [{"thing": "sun", "label": "mild day: 2 to 4 centimetres"}, {"thing": "warning", "label": "hard frost: hardly any"}], "steps": [{"cue": "mild", "show": "what salt clears on a mild day"}, {"cue": "hard", "show": "almost nothing in frost"}]}

### none

SCRIPT
[1] And what would you do in my place?

ANSWER
{"id": "1", "idea": "He asks the viewer", "recipe": "none", "why": "a question to the viewer", "steps": []}

## The drawings (`thing`, `from`, `to`, `holder`)

person, group (people), man, woman (head and shoulders), standing_man,
standing_woman (the whole figure), child, phone, laptop, camera, book, pencil,
paper, mail (an envelope), message, megaphone (announce), key, lock, safe, gear
(settings, a machine), power (switch on), pill (medicine), medical (a doctor, a
hospital), check (done), checks (arrived), no (a cross), question, warning, idea
(a lamp), star, heart, flag, place (a map pin, an address), search, chart,
scale (two pans), money, clock, calendar, house, bed, table (furniture), oven, pot, cup,
bread, apple (food), fire (heat), water, sun (day), moon (night), cloud, tree,
dog, car, train, bicycle, plane, internet (a globe), wifi, radio (a mast),
server, network (linked points), app.

Take the drawing of the thing he names. An action is drawn by the thing it is
done to: "Close the lid" a pot, "Turn brown" the bread. Never one that means
something else: no key for "Lid off", no map pin for "Sunday" (a calendar).
A table of data is paper or chart. In a bed or a room is T22 with the holder house.
man and woman only when he says so, else person. Use a different drawing for
each thing of one slide, unless it is the same thing again.

## The other fields

`idea`: one sentence. `title`: usually left out; at most 14 characters.
`show`: a few words, what appears. `numbers`: `{name, formula, inputs}`; name
one word; inputs are his numbers or earlier names; formula one of `sum`,
`difference` (first minus second), `product`, `ratio` (first divided by
second), `percent` (what percent the first is of the second), `percent_of`
(the first percent of the second).

## Answer

`FORMAT: json` → only JSON: `{"sections": [ … ]}`, one ANSWER as above for each
middle section, in order, [intro] and [outro] left out.
`FORMAT: text` → the same in words: per section the idea, the recipe, its
fields, the steps with their cue words, the numbers with their formulas.

## INPUT

```
FORMAT: text
SECTIONS ([intro] [1] … [outro], his narration, fixed):
```
