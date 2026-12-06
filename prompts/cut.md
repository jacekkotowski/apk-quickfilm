# cut — a script over its budget → cut what is said twice, never the words

The author wrote or recorded this script; it is over its length. You propose
cuts. **You do not rewrite.** He decides.

## How to cut

1. Cut only **whole sentences** (and whole sections). Never shorten a sentence,
   never split one, never reword to save words. Need two seconds? Pick a
   different sentence.
2. Candidates, cheapest first:
   - a section with no words (a picture marked `-`): shorten its hold, not text;
   - a sentence said twice: the intro and the closing often make the same point,
     and two pictures of the same thing often describe the same thing;
   - then the weakest link in the argument — say plainly that this one is a
     judgement.
3. Never cut one of his practical points or tips to keep background or a study.
4. Aim a little under the target (for 3:00, aim at about 172 s).

## Length

Use the words allowed or the target seconds in INPUT, at the rate given
(default 1.47 words/s; 3:00 = 265 words).

## Answer

`FORMAT: json` → only the JSON of `answer.schema.json`, task `"cut"`:
every cut sentence in `changed` (`what: "cut"`, `was` = the sentence word for
word, `why`, `seconds_saved`); `sections` = the script with the cuts applied,
every kept sentence unchanged.
`FORMAT: text` → one table: section | sentence cut (word for word) | seconds
saved | why. Then the total that remains, and which cut is a judgement.
Then the script with the cuts applied. Nothing else.

## INPUT

```
FORMAT: text
TARGET: <seconds> or <words>
RATE (words/s, if known):
SCRIPT ([intro] [1] … [outro]):
```
