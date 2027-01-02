# Core API (step 1): films, word budget, split, export

For the screens. Three classic scripts, no libraries, no DOM; load them in this order:

```html
<script src="js/core/counted.js"></script><!-- window.QFCounted (0.60: numbers and what they count) -->
<script src="js/core/film.js"></script>   <!-- window.QFFilm -->
<script src="js/core/store.js"></script>  <!-- window.QFStore -->
```

In node (tests): `require('./film.js')`, `require('./store.js')`. Tests: `bash tests/run.sh`
(`tests/js/core_test.js`).

**The rule:** nothing here changes his words. `budget()` only counts and marks; the split
only cuts at blank lines; the export only joins. All functions that change a film change
it in place and set `film.updated`; none saves it (call `store.save(film)`).

## The film (JSON, saved as is)

```js
{ version: 1, id: "f…" /* a-z 0-9 - */, title: "Mój film", length: 60 | 180 | null,
  rate: 2.14 /* words per second of the finished film */, created: ISO, updated: ISO,
  sections: [ {kind: "intro", text, key: "intro"}, {kind: "middle", text, key: "s…"}, …, {kind: "outro", text, key: "outro"} ] }
```
Every section has a `key` (step 2): `"intro"`, `"outro"`, or `"s"` + letters and digits for a middle section. It moves
with the section and names its takes' folder (`films/<id>/<key>/`). `fromJSON` gives keys to a film saved without them
(and replaces a repeated one) and then sets the non-saved flag `film.keysAdded`, so the screen saves the film once.
`ensureKeys(film)` does the same on any film.

A section may have `said: {"2": "the words he read in take 2"}` (0.60). `heard(section, takeNo)` writes it (his text, or his
slide's words when it has none: `spoken`); `needsRedo(section, takeNo)` is true when the section's words are others now
(case, punctuation and line breaks aside) and the take does not count. A take without `said` (made before 0.60) counts unless
a split or a join came after it (`redo`, 0.59). Nothing is deleted.
A section may have `unfinished: [2]` (0.61): takes that began and that he did not end himself. `begins(section, takeNo)` writes
it when a take begins, `heard` takes it away when he taps Next part or Done (or "Use take2"); `brokenOff(section, takeNo)` says
whether it is there, and then `needsRedo` is true.

### Slides (0.14)

A middle section may have `slide`, a picture made from templates instead of the text card (a film without it loads
as before; `title`, `points` and `number` are drawn by `slides.js`, below; the others come later). `fromJSON` checks the shape and throws for an unknown kind or a
field of the wrong type; unfinished content is not an error (a draft must be saved), see `slideProblems`.

| kind | fields |
|---|---|
| `title` | `title`, `subtitle` |
| `points` | `points`: [strings], 2 to 5 when finished |
| `number` | `number` (text, e.g. `"95%"`), `caption` |
| `code` | `a`, `b` (text, lines of at most 18 characters; 26 for a template of the library or its code changed by hand, 0.63), `cross` (the word where the view moves from A to B; empty: the empty line in his text), `langs` (0.63, `["r", "sql"]`: the language of each side, its name above the code; the view moves when he says the second one's name) |
| `chart` | `rows`: [{`label`, `value`}] from lines `name: value` (`parseChart`) |
| `diagram` | `edges`: [{`from`, `to`}] from lines `A -> B` (`parseDiagram`) |
| `scene` (0.40) | `idea`, `recipe` (`T02` / `T05` / `T07`), `title`, `params` (resolved numbers: T02 `{n, k, label, spread}`, T05 `{a: {value, words}, b: {value, words}, scale, unit}`, T07 `{rows}`), `cues` (one cue word a step), `shows`; made by ☢️ Slides, and since 0.63 by the library (`P01` bars, `P02` many values, `P03` bubbles, `P04` curve, since 0.64 `P05` four outcomes, `P06` cut-off, `P07` how far off, `P08` way back, `P09` compass, `P10` from A to B, and the T recipes; then `cues` is empty and each step waits for the words it shows) |

0.63: a slide made in the library also has `form: {pic, v}`, what he filled in, so it opens again; `section.fill = {pic, v}`
(`setFill(film, i, form|null)`) is a picture he has not finished: it waits beside the slide the film still shows, and goes
with the next `setSlide` or `setPhoto`.

Functions: `setSlide(film, i, slide|null)` (null or kind `"none"` removes it), `parseChart(text)` and
`parseDiagram(text)` -> `{rows|edges, bad: [{line, text}]}` (a bad line is reported, never guessed),
`longCodeLines(slide)` -> `[{side, line, length}]` over 18 characters, `slideProblems(slide)` -> sentences ([] = ready).
`codeProposal({a, b, cross}, said, splitAt)` -> `{slide, problems}`: Gemini's Code answer (0.20) as a code slide, and what
closes Accept (a line over 18 characters, an empty side, a cross word not in `said` after its first word); nothing is shortened.
`SLIDE_KINDS`, `CODE_MAX` (18).

Always: `sections[0]` is the intro, the last is the outro, at least one middle section
between them. An intro or outro may be empty text. Text is NFC with `\n` line ends.

### Photos (0.21)

A middle section may have `photo: {move}` instead of a slide (one picture per section: `setPhoto` removes the slide,
`setSlide` removes the photo). `move` is one of `PHOTO_MOVES`: `auto` (the phone chooses, as the desktop does), `push_in`,
`pull_out`, `pan_left`, `pan_right`, `tilt_up`, `tilt_down`, `drift_left`, `drift_right`, `rise`, `static`; anything else
reads as `auto`. `setPhoto(film, i, photo|null)`. The picture is not in the film: the phone keeps it as
`films/<film>/<key>/photo.jpg`. Make film sends each section's `photo` (its move, or `""`).

## QFSlides (slides.js, 0.14)

`<script src="js/core/slides.js"></script>` (window.QFSlides; node: `require`). A slide as one 1080x1920 PNG per step:

| kind | steps (each step's text, for the timing) |
|---|---|
| `title` | title; + subtitle (if any) |
| `points` | empty frame (`""`); + point 1; + point 2; ... (blank lines skipped) |
| `number` | number; + caption (if any) |

- `render(slide, {said})` -> Promise of `{engine: 'canvas', why: '', kind, steps, texts, pngs: [data URL], bounds}`.
  Drawn with Canvas 2D (0.28; manim-web until 0.27, removed: same layout, mean difference 0.06-0.56 of 255). Dark frame
  `#14202e`, text `#e8edf3`, serif (Maker's text card). Text is shrunk in 4 px steps until it fits x 90-990, y 200-1720,
  and the drawn bounds are checked again (throws if outside).
- `layout(slide, measure)` -> `{kind, steps, texts, items}` (no DOM; `measure(text, px)` = line width).
- 0.40: a `scene` is drawn by the kit (`QFScene.build` + `QFKit.draw`, each step whole), `engine: 'kit'`, its texts the
  cue words; it is checked again first (`QFScene.check`) and throws on a fault. Needs kit.js, recipes.js, scene.js loaded first.

## QFScene (scene.js, 0.40)

`proposal(spec, said, measure, script)` -> `{slide, scene, problems}`: one section of Gemini's ☢️ Slides answer (prompts/scene.md)
checked by rules: the recipe one of `RECIPE_NAMES`; `numbers` [{name, formula, inputs}] computed by `FORMULAS` (sum,
difference, product, ratio, percent, percent_of), each input a number of `said` or a name before it (0.51: with `script`, the whole film's text, a number of any section); every number written
on the slide is in `said` or computed (within its own rounding); one cue word a step, each in `said` after the one before;
the frame (`QFKit.problems`), no text overlapping, at most 3 things moving a step. `slide` is null when there is nothing
to draw (recipe `none`, unknown, or params that cannot be read). `build(slide, measure)` -> kit scene; `check(slide,
measure)` -> sentences; `untrue(slide)` (0.56) -> what is false on it, in words: a T08 formula or a T07 row whose result it does not make,
a formula holding its own result, T05 with two equal values, T11 with said = truth (part of `proposal` and `check`; a formula with words
or units inside is not judged); `readings("10,000")` -> both readings; `numbersOf(text)`, `compute`, `cueProblems`.
0.73, pictures of things (`things.js`, `QFThings`, loaded before scene.js): recipes T21 ways between two ends (`from`, `to`,
`things`), T22 things in one place (`holder`: phone, paper, house), T23 one thing in numbered parts (`from`, `parts`, `holder`), T24 one
thing after another; a thing is `{thing: a name of THINGS, label, off}`. `thingsOf` reads them, `notHis(label, script)` = the words that are
not his, `hisCase` = his capitals, `QFThings.crossed` = a line through a name. `proposal(...).none` = Gemini chose no picture.
0.74: T25 1 to 6 symbols side by side (`things`; the library's, and since 0.77 Gemini's too: longer words stand beside their symbol); `QFThings.GROUPS` = the symbols in the groups he picks from,
`titleOf(name)` = its name on the page.
- `save(Android, filmId, key, result)`: `savePng("films/<film>/<key>/slide/stepN.png", dataUrl)` for each step, then
  `saveResult(".../slide/slide.json", {kind, steps, texts, engine})`; Java (`Slides.java`) removes older steps past
  `steps`. `remove(Android, filmId, key)`: an empty slide.json removes the folder (the film shows the text card).

The Write screen draws every ready slide on Save and before Make film (once per change) and shows the steps small.
Maker (`Slides.java`) shows step 0 from the section's start and each next step with a 0.4 s crossfade where its share
of the speech in the take begins (Captions: speech by level, shared by letters).

0.30, code: one 2160x1920 board (`layout` gives `w: 2160`, `steps: 1`, `columns: true`, `parts`), A in the left
column and B in the right, each with the frame's margins, one monospace size. `parts` = his words before and from the
cross word (`splitAt`), else above and below his first empty line (`splitAtBlank`), else `[]`. slide.json adds
`columns: true, parts`. Maker pans the camera from A to B with the desktop's `columns` move (`Moves.columns`), the 2.0 s
pan centred on B's first words (`Slides.crossAt`: the word's time (TinyASR since 0.72), else letters; no parts: 0.375 held on each column).

## The library of pictures (0.63)

Load `plots.js` and then `schemes.js` before scene.js, then `codes.js` and `library.js` after slides.js (the order in write.html); the screen is
`js/screens/pictures.js`. All but the screen are plain JS without a DOM and run in node.

- `QFLibrary` (library.js): `SHELVES`, `PICS` (one entry a picture: `id`, `shelf`, `name`, `when`, `parts`, `ask`, `eg`,
  `slide(v, measure)`), `pic(id)`, `onShelf(shelf)`. A form `v` = its blanks by name, rows as `rows: [[...]]`.
  `empty(id)`, `example(id)`, `blanks(id, v)` -> `[{id: "title" | "rows.0.1", kind, eg}]`, `get` / `set(v, blank, text)`,
  `missing(id, v)` -> the blanks still to fill, `state(id, v, measure)` -> `{missing, slide, problem, note}` (`slide` null while
  a blank is empty or something is false or does not fit; `problem` = one plain sentence), `fits(text, {measure, first})` ->
  at most 3 `{pic, v}` with his own numbers, `read(slide)` -> `{pic, v}` of any slide, one made before 0.63 too,
  `nameOf(slide)`, `tokens(text)` and `put(id, v, ring, tokens, i, last, chosen)`: a tap on one of his words,
  `carry(from, v, to)`: what he filled in goes with him to the next picture.
- `QFCodes` (codes.js): `IDEAS`, `LANGS`, `langsOf(idea)`, `code(idea, lang, names)` -> the lines with his names, quoted as that
  language wants them, `ideaOf(text)`, `langsIn(text)`. Every template but DAX has really run (`tests/codes/run.py`).
- `QFPlots` (plots.js): `num("1,200")` -> `{value, text}` or null, `axis`, `bars`, `histogram`, `bubbles`, `curve` -> a kit scene
  `{background, steps, says}`; each throws one plain sentence when it cannot be drawn.
- `QFSchemes` (schemes.js, 0.64): the sums `crowd`, `beyond`, `misses`, `back`, `toMap`, `way`, and the drawings `outcomes`,
  `cutoff`, `faroff`, `wayback`, `compass`, `points` -> a kit scene as in plots.js. `full` = 360 or 6400, the whole circle.
- `QFFilling` (filling.js, 0.65, after library.js; "☢️ Fill it for me"): `ask(pic, text)` -> the JSON for `geminiAsk("fill", ...)`
  (`{input, schema}`), `read(pic, text, answer)` -> `{v, picks, unsaid, out}` (only what stands in his text; null: unreadable),
  `merge(pic, v, got, measure)` -> `{v, n, check, long}` (empty blanks only), `room(pic, v)`: is there a blank it could fill.
- `QFPictures.make(host)` (pictures.js) -> `{open(i, pic), onFill(event), onBack(), onPhoto(at, why), again(), at()}`; `host` is what the Write
  page lends (its film, photos, ☢️ Code). Nothing in it saves.

## QFFilm (film.js)

| function | in | out |
|---|---|---|
| `newFilm(title, length)` | title; `60`, `180`, `null` (or `"none"`) | a film: empty intro, one middle, outro. Other lengths throw. |
| `split(text, {intro, outro})` | pasted text; flags: first paragraph is the intro / last is the outro | `sections` array. Paragraph = text between blank lines. Without flags every paragraph is a middle section. |
| `fromText(title, length, text, opts)` | as above | a film whose sections are `split(text, opts)` |
| `setText(film, i, text)` | section index, new text | the film |
| `setTitle(film, t)`, `setLength(film, l)`, `setRate(film, r)` | | the film. `r` = his measured words/s (0.3–5) |
| `addSection(film, at?, text?)` | index 1..sections.length-1; default: before the outro | the new section's index |
| `removeSection(film, i)` | a middle index | the film; throws for intro/outro or the last middle |
| `moveSection(film, from, to)` | any indexes | the film (drag to reorder); the first is then the intro, the last the outro, keys stay with their sections (0.68) |
| `label(film, i)` | | `"Intro"`, `"1"`, `"2"`, …, `"Outro"` |
| `countWords(text)` | | number of words (a run of non-space with a letter or digit, any alphabet: `się`, `e-mail` = 1; a lone `-` = 0) |
| `wordsOf(text)` | | `[{word, start, end}]` (offsets into the cleaned text) |
| `paragraphs(text)` | | the paragraphs `split` uses |
| `allowance(film)` | | `{total, intro, middle /* each middle section */, outro}` or `null` (no limit). total = round(length × rate): 60 s → 128, 180 s → 385; split 15 / 55 / 30 %. |
| `budget(film)` | | see below |
| `toJSON(film)` / `fromJSON(textOrObject)` | | text / a checked film (throws on a bad shape) |
| `exportFiles(film)` | | see Export |
| `folderName(title)` | | the export folder name: title without `<>:"/\|?*`, control chars, trailing dots/spaces; ≤ 100 chars; Polish letters kept |
| `slug(title)` | | the desktop's slug (`timeline.py`): `"Kołakowski Żółć"` → `"kolakowski-zolc"` |
| `utf8(text)` | | `Uint8Array` of UTF-8, no BOM (for a browser download) |

Constants: `RATE` 2.14 (0.60: his six newest films; a film saved with the old 1.47 is read with it), `LENGTHS` [60, 180, null], `SHARE`, `FILES`
(`script_intro.txt`, `narration.txt`, `script_outro.txt`), `NO_WORDS` `"-"`.

### `budget(film)`

```js
{ rate, limitSeconds /* 60|180|null */, anyOver,
  total:    { words, seconds, allowed /* null = no limit */, left /* allowed - words, negative = over */, over },
  sections: [ { index, kind, label, words, seconds, allowed, left, over,
                overStart /* char offset of the first word past `allowed`, -1 if not over */ } ] }
```
0.60: `over` of a section (and `overStart`) only while the whole film is over; a film that fits has nothing to cut.
Seconds are words / rate, one decimal. Use `overStart` to colour the words past the budget
(`text.slice(overStart)`); offsets are into `QFFilm.clean(text)`, which equals the stored text.

### Export

`exportFiles(film)` → `{ folder, slug, files: { "script_intro.txt": text|null, "narration.txt": text|null, "script_outro.txt": text|null }, notes: [string] }`

- Same names and format as the desktop (`ai-film-lab-v2` `film/ffilm/booth.py`): intro and
  outro for the camera windows; `narration.txt` = one paragraph per middle section, blank line
  between. UTF-8, no BOM, `\n`, one `\n` at the end.
- `null` = not written (empty intro, empty outro, all middle sections empty); `store.exportFilm`
  then removes an old copy.
- An empty middle section is written as `-` (desktop: a picture with no words).
- `notes` (show them after an export): empty sections, a blank line inside a section (written as
  one line break, since on the desktop a blank line starts the next picture), a section starting
  with `[5]` (the desktop reads it as "put on picture 5").

## QFStore (store.js)

`var store = QFStore.makeStore();` (uses `window.Android` if present, else `localStorage`).

| function | out |
|---|---|
| `store.hasBridge` | true on the phone |
| `save(film)` | where: a file path (phone) or `"localStorage"` (PC). Throws on a bridge error. |
| `load(id)` | the film, or `null`; throws if the saved text is not a film |
| `list()` | `[{id, title, length, updated, words}]`, newest change first; an unreadable file is listed with `error` |
| `remove(id)` | — |
| `exportFilm(film)` | `exportFiles(film)` plus `where`: the folder path on the phone (`<filesDir>/export/<folder>`), `null` on the PC (there offer `files` as downloads, e.g. `new Blob([QFFilm.utf8(text)])`) |
| `on(event, fn)` → unsubscribe fn; `off(event, fn)` | |

Events (`fn(data)`): `saved` {id, where}; `removed` {id}; `exported` {id, folder, where, notes}.

## Bridge (MainActivity → Films.java), all return String

`filmSave(id, json)` → path · `filmLoad(id)` → json or `""` · `filmList()` → JSON array of ids ·
`filmRemove(id)` → `"ok"` (0.66: with all the film has in the app; `error:` while it is being made) · `cleaned()` → `""` or, once, `{films, bytes}`: what films deleted before 0.66 had left (0.67) · `exportFile(folder, name, text)` → folder path (`""` text deletes the
file; only the three names are allowed). Errors start with `error:`. Files: `<filesDir>/films/<id>.json`,
`<filesDir>/export/<folder>/`.

## Prompts

The prompts pack (`prompts/` in the repo) is copied into the APK at build time as
`assets/prompts/`, readable by the page at `prompts/write.md` etc. (`text/plain`). Not under
`app/assets` in the repo, so on the PC the page does not see it.

## 0.28: the slide picked from his text (film.js)

- `autoSlide(text)` -> a slide or null, by plain rules on his written text, in this order: every line "A -> B" ->
  diagram; 2-11 lines "name: number" -> chart; 2-5 lines -> points (his lines word for word); exactly one distinct
  number in the text -> number, with the words that say what it counts (0.60, `counted.js`: "50 percent", "one in 1,024",
  "about 130,000 citizens", "week 15"); else null (the text card). `numbersIn(text)` lists the numbers.
- `slideOf(section)` -> `{slide, auto}`: a photo or `noSlide` -> null; his own `slide` -> it; else `autoSlide(text)`.
- 0.34: `autoSlide(text, {first})` and `slideOf(section, film)`: in the film's FIRST middle section, one line of at most
  8 words (`TITLE_WORDS`) that is no other kind -> title (his line, no subtitle); not when the cover is on and the line
  is the film's title (letters and digits compared), so the title is not shown twice.
- `section.noSlide = true`: None on his word. `setSlide(film, i, {kind: 'none'})` sets it, `setSlide(film, i, null)`
  goes back to Auto, any real slide clears it.

## A pasted article (0.75)

- `pasteInto(film, text, {intro, outro, links})` -> `{title, sources, marks}`: `split` after the title on top (film.title), the
  lines under "Sources" (`film.sources`) and the marks [n] are set aside. `links` = `[{line, label, url}]`, put behind the same words.
- `setAside(film, links)`: the same for a text already in the sections; null when there is no sources line.
- `film.full` = the whole text with its marks; `film.youtube` = `{title, notes}`, as he last had them (`youtube.js`).
