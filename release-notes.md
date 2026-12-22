## QuickFilm 0.49: ☢️ Slides works on longer films

- **☢️ Slides failed on any film with 8 or more middle sections**: Gemini refused the request (HTTP 400, "too many states"), because the answer's shape repeated the full slide description once per section. Now it is one list, the same size for any number of sections.
- **A share of more than 400 dots ran off the frame** when the cases sat at the edge (Gemini's "19 of 518" was closed by "dots runs past the side"). The grid now leaves room for the larger case dots.

Tested against the real Gemini: your 9-section text now gets an answer. Every section is "no recipe", because the recipes draw numbers and your text has none, so each keeps its simple slide. A numbers script (the Down syndrome example): 5 of 5 slides can be accepted with gemini-3.5-flash, 3 of 5 with flash-lite (it gives too few steps). Not tested on a phone.
