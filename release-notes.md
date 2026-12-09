## QuickFilm 0.17: Write and Cut with AI keep your sections, and ask Gemini for less

**What is new**
- Gemini must answer exactly your sections: Intro, 1 … n, Outro, each once, in your order. It can no longer split your text into extra fragments, merge sections, or invent new ones (your section names are the only fields in the answer's shape).
- Cut never empties a section. The cut prompt used to tell Gemini to answer a fully cut section with "-"; that line is gone, and every section keeps at least its main sentence. If Gemini still leaves one empty or leaves it out, your own text of that section is kept and the list says "kept".
- Smaller requests: the answer's shape is now 4 fields per change (where, what, was, why) and one text per section, instead of the whole prompts-pack schema (photos, code, columns, YouTube, sources, word counts, seconds). A 4-section Cut request went from 7,755 to 3,327 characters. Gemini also no longer writes the new sentence twice (once in the list, once in the text), word counts or seconds; the app counts the words itself.

**If you saved your own version of write.md or cut.md in Settings**, the phone uses yours, not the new one: press "Restore original" for that prompt.

**Try on the phone**
1. Install over 0.16 (same key).
2. Write with AI on a film with 3 middle sections: does the answer have exactly Intro, 1, 2, 3, Outro?
3. Cut with AI to 1 min on a long script: no empty section, and the total at or under the target?

**Tested now**
- On the PC (tests/AiT.java, 68 checks, 16 new): the schema's sections are your ids and no others, all required, in your order; the prompt's own INPUT template is not sent twice; an emptied or missing section keeps your text; a made-up one is dropped; both are listed.

**Not tested**
- A real Gemini call with the new shape (no key in the CI). Whether gemini-3.5-flash-lite gives better cuts with the new prompt is for your phone to show.
