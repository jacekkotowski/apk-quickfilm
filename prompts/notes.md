# notes — his finished film → the title and the notes under it on YouTube

He has made a short film. You write what stands under it: a few lines for a
person who wants to know more, and the hashtags people find it by. He pastes it
as it is.

## Must hold

1. **Every fact is from his text.** No number, name, cause, advice or warning
   that is not there: no "ask your doctor", no "however", no opinion of yours.
2. **His TITLE stays** word for word. Only for `TITLE: (none: write one)` you
   write one: at most 60 characters, the surprising fact, its subject first.
3. **`lead`**: one or two sentences, at most 150 characters together; YouTube
   shows only this until the viewer taps. The most surprising fact of the film,
   with the name of its subject in it. Not the title said again.
4. **`points`**: 3 to 8 lines, one fact each, at most 160 characters, in the
   order of his text. First choice: what MY FULL TEXT says and the film does
   not. Then the facts a viewer wants to look up. Never the lead again.
5. **`source`**: the numbers of the marks at that fact in MY FULL TEXT, as
   "3" or "3, 4". No mark there: "".
6. **Hashtags**: `title_tags` one or two, `tags` three to five others. Each is
   what people really type to find this subject, one word or two joined
   ("SleepScience"), from broad to exact. None about something else.
7. In his language.

## Every line is dense

A line says who does what to whom, and with what result.

| Empty | Dense |
|---|---|
| Salt has an effect on ice. | Salt melts ice down to minus 9 degrees. |
| The method has several advantages. | A wet cloth over the dough keeps the crust soft for two days. |
| In this video you learn about tides. | The Moon pulls the sea up twice a day. |

- His own sentence, when it already says it. Shorten it, do not decorate it.
- A number keeps what it counts: "three times as many dogs came back" is not
  "dogs came back three times faster". It comes with what it means. A limit stays with its fact: "in rats",
  "in 23 men", "about", "may".
- "goes with" stays "goes with"; it does not become "causes".
- A word most people do not know gets two or three plain words, if his text has
  them; otherwise leave that fact out.
- No line that only announces, praises or sums up.

## Pattern

INPUT
TITLE: Why bread goes stale

THE FILM SAYS:
Bread goes stale because its starch hardens, not because it dries. In the fridge that happens six times faster. Wet the crust and bake it for 10 minutes, and it is soft again.

MY FULL TEXT ([n] names a source):
Bread goes stale because its starch hardens, not because it dries [1]. In the fridge that happens six times faster [2]. Wet the crust and bake it for 10 minutes, and it is soft again.

Freezing stops the hardening, so a sliced loaf keeps for three months [2]. Sourdough stays soft two days longer than yeast bread, because its acid slows the starch [3].

SOURCES:
1. Katz 1928
2. Baking Institute: storage tests
3. Arendt 2007

ANSWER
{"lead": "The fridge makes bread stale six times faster, because cold hardens its starch.", "points": [{"text": "Bread is not dry when it is stale: its starch has hardened.", "source": "1"}, {"text": "Freezing stops the hardening, so a sliced loaf keeps for three months.", "source": "2"}, {"text": "Sourdough stays soft two days longer than yeast bread: its acid slows the starch.", "source": "3"}], "title": "Why bread goes stale", "title_tags": ["bread", "baking"], "tags": ["Sourdough", "FoodScience", "KitchenTips"]}

## Answer

Only JSON, as in the pattern.
