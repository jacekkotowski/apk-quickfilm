# Core API (step 1): films, word budget, split, export

For the screens. Two classic scripts, no libraries, no DOM; load them in this order:

```html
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
  rate: 1.47 /* words per second */, created: ISO, updated: ISO,
  sections: [ {kind: "intro", text, key: "intro"}, {kind: "middle", text, key: "s…"}, …, {kind: "outro", text, key: "outro"} ] }
```
Every section has a `key` (step 2): `"intro"`, `"outro"`, or `"s"` + letters and digits for a middle section. It moves
with the section and names its takes' folder (`films/<id>/<key>/`). `fromJSON` gives keys to a film saved without them
(and replaces a repeated one) and then sets the non-saved flag `film.keysAdded`, so the screen saves the film once.
`ensureKeys(film)` does the same on any film.

### Slides (0.14)

A middle section may have `slide`, a picture made from templates instead of the text card (a film without it loads
as before; the engine that draws it comes later). `fromJSON` checks the shape and throws for an unknown kind or a
field of the wrong type; unfinished content is not an error (a draft must be saved), see `slideProblems`.

| kind | fields |
|---|---|
| `title` | `title`, `subtitle` |
| `points` | `points`: [strings], 2 to 5 when finished |
| `number` | `number` (text, e.g. `"95%"`), `caption` |
| `code` | `a`, `b` (text, lines of at most 18 characters), `cross` (the word where the view moves from A to B) |
| `chart` | `rows`: [{`label`, `value`}] from lines `name: value` (`parseChart`) |
| `diagram` | `edges`: [{`from`, `to`}] from lines `A -> B` (`parseDiagram`) |

Functions: `setSlide(film, i, slide|null)` (null or kind `"none"` removes it), `parseChart(text)` and
`parseDiagram(text)` -> `{rows|edges, bad: [{line, text}]}` (a bad line is reported, never guessed),
`longCodeLines(slide)` -> `[{side, line, length}]` over 18 characters, `slideProblems(slide)` -> sentences ([] = ready).
`SLIDE_KINDS`, `CODE_MAX` (18).

Always: `sections[0]` is the intro, the last is the outro, at least one middle section
between them. An intro or outro may be empty text. Text is NFC with `\n` line ends.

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
| `moveSection(film, from, to)` | middle indexes | the film (drag to reorder) |
| `label(film, i)` | | `"Intro"`, `"1"`, `"2"`, …, `"Outro"` |
| `countWords(text)` | | number of words (a run of non-space with a letter or digit, any alphabet: `się`, `e-mail` = 1; a lone `-` = 0) |
| `wordsOf(text)` | | `[{word, start, end}]` (offsets into the cleaned text) |
| `paragraphs(text)` | | the paragraphs `split` uses |
| `allowance(film)` | | `{total, intro, middle /* each middle section */, outro}` or `null` (no limit). total = round(length × rate): 60 s → 88, 180 s → 265; split 15 / 55 / 30 %. |
| `budget(film)` | | see below |
| `toJSON(film)` / `fromJSON(textOrObject)` | | text / a checked film (throws on a bad shape) |
| `exportFiles(film)` | | see Export |
| `folderName(title)` | | the export folder name: title without `<>:"/\|?*`, control chars, trailing dots/spaces; ≤ 100 chars; Polish letters kept |
| `slug(title)` | | the desktop's slug (`timeline.py`): `"Kołakowski Żółć"` → `"kolakowski-zolc"` |
| `utf8(text)` | | `Uint8Array` of UTF-8, no BOM (for a browser download) |

Constants: `RATE` 1.47, `LENGTHS` [60, 180, null], `SHARE`, `FILES`
(`script_intro.txt`, `narration.txt`, `script_outro.txt`), `NO_WORDS` `"-"`.

### `budget(film)`

```js
{ rate, limitSeconds /* 60|180|null */, anyOver,
  total:    { words, seconds, allowed /* null = no limit */, left /* allowed - words, negative = over */, over },
  sections: [ { index, kind, label, words, seconds, allowed, left, over,
                overStart /* char offset of the first word past `allowed`, -1 if not over */ } ] }
```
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
`filmRemove(id)` → `"ok"` · `exportFile(folder, name, text)` → folder path (`""` text deletes the
file; only the three names are allowed). Errors start with `error:`. Files: `<filesDir>/films/<id>.json`,
`<filesDir>/export/<folder>/`.

## Prompts

The prompts pack (`prompts/` in the repo) is copied into the APK at build time as
`assets/prompts/`, readable by the page at `prompts/write.md` etc. (`text/plain`). Not under
`app/assets` in the repo, so on the PC the page does not see it.
