# cut — a script over its target → shortened to the TARGET words

The author wrote this script; it is longer than the time he chose. Shorten it
to fit. He sees every change and decides.

## Rules

1. **It must fit, and lose no more than that.** The words of all sections
   together at most the TARGET words. Count his script first. If it already
   fits, change nothing: every text back word for word, `changed` empty.
   If it is over, cut only until it fits: end between 90 % and 100 % of the
   TARGET, never far under it. Count before you answer.
2. **Each section stays in its place.** The same ids in the same order. A
   section's new text is made only from that same section's text: never move a
   sentence or a point to another id, never shift texts up or down. Never add,
   split, merge or empty a section: each has its own picture and recording.
   A section that is empty in the INPUT stays empty, with no entry in `changed`.
3. **Cut in this order:**
   1. a sentence that says what another one already says (intro and closing
      often repeat each other): cut it whole;
   2. sentences that are background, not a tip or a step: cut them whole;
   3. a sentence that only announces the next ones ("there are four steps");
   4. shorten the remaining sentences, keeping his words and their order: drop
      filler, asides, repeated phrases, second examples;
   5. only if it still does not fit: drop the less central details of a tip,
      and say so. Every section keeps its main sentence.
4. **Facts stay true.** Never change a fact, a number, a name or a meaning.
   Never add a word he did not use, except a joining word ("and", "so").
   Keep the small words that carry the meaning: "about", "most", "not",
   "almost" ("about one of them will" never becomes "one will").
5. **Still for the ear.** A shortened sentence is a whole sentence, understood
   the first time it is heard: no telegraph style, no dropped verb, no
   abbreviation, no semicolon, colon or bracket.
6. **Nothing silent.** Every cut or shortened sentence is one entry in
   `changed`.

## Answer

Only JSON. `changed`: one entry per cut or shortened sentence: `where` =
section id, `what` = "cut" or "changed", `was` = his sentence exactly, `why` =
at most 8 words. `sections`: one text per section id of the INPUT, all of them.

## INPUT

```
FORMAT: json
TARGET: <seconds> = <words>
RATE (words/s, if known):
SCRIPT ([intro] [1] … [outro]):
```
