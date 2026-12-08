# cut — a script over its target time → shorten it to that time

The author wrote or recorded this script; it is longer than the time he chose.
You shorten it so that it fits that time. He sees every change and decides.

## How to shorten

1. The result MUST fit: the total words of all sections at most the TARGET
   words. Count them. If it does not fit yet, cut more before you answer.
2. Cheapest first:
   - a sentence said twice: the intro and the closing often make the same
     point, and two pictures of the same thing often describe the same thing.
     Cut the whole sentence.
   - then whole sentences that are background, not his point or tip.
   - only if it still does not fit: shorten sentences. Keep his words and
     order; drop filler, asides and repeated phrases; never change a fact,
     a number or a name.
3. Never drop one of his practical points or tips while background stays.
4. Keep his sections: the same ids in the same order ([intro], [1] … [n],
   [outro]). Never add a section, never split one, never answer a section with
   no words. A section whose words were all cut keeps its id with the text "-".
5. Aim a little under the target (about 95 % of the TARGET words).

## A shortened sentence is still written for the ear

- It is understood the first time it is heard, by anyone: informative, never
  cryptic, never ambiguous. No shorthand, no dropped subject or verb, no
  telegraph style, no abbreviation he did not use.
- A term he explained keeps its few plain words; cut a whole sentence before
  you cut the explanation of a term the next sentences need.
- Mostly 12–25 words a sentence. No semicolons, colons, brackets. Do not chop
  one sentence into tiny ones.

## Length

Use the TARGET words, at the rate given (default 1.47 words/s; 1:00 = 88
words, 3:00 = 265 words).

## Answer

`FORMAT: json` → only the JSON of `answer.schema.json`, task `"cut"`:
every change in `changed`: a cut sentence as `what: "cut"`, `was` = the
sentence word for word; a shortened sentence as `what: "changed"`, `was` = the
sentence word for word, `now` = the shorter one; each with `why` and
`seconds_saved`, `judgement: true` when it is a matter of taste.
`sections` = the whole script after the changes, every section of the INPUT
in order, each with its `words`. `total_words` = their sum.
`FORMAT: text` → one table: section | was | now (empty for a cut) | seconds
saved | why. Then the total words and seconds. Then the script after the
changes. Nothing else.

## INPUT

```
FORMAT: text
TARGET: <seconds> or <words>
RATE (words/s, if known):
SCRIPT ([intro] [1] … [outro]):
```
