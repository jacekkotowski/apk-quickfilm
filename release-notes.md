## QuickFilm 0.15: ☢️ Cut shortens to your chosen length, ☢️ Write makes no empty sections

**What is new**
- ☢️ Cut now shortens the script to the length you chose (1 min or 3 min). Gemini first cuts whole sentences that say something twice, then background sentences, and only then makes sentences shorter. Every cut and every shortened sentence is listed with what it was. Your text changes only when you tap Accept.
- The answer says whether the new text fits: "… / 88 words", in red with "Still over the target by N words" when it does not.
- ☢️ Write and ☢️ Cut keep your sections: Gemini is asked for one section per section you have, in your order, none empty. If it still sends an empty section, the app leaves it out and says how many it left out. An empty intro stays the intro, so it no longer pulls your first section into its place.
- The prompts ask for text that is informative but never cryptic or ambiguous: understood the first time it is heard, a concrete case before the general rule, no jargon, not dense and not chopped. A shortened sentence must stay as clear.

**Also in this version (from 0.14)**
- Slides for voice sections (Title, Points, Number), a leaner screen, one camera button per section.

**Try on the phone**
1. Install over 0.14 or 0.13 (same key). In Settings, paste your Gemini key.
2. Open a film that is over 1 min, choose "1 min", tap ☢️ Cut. Does the new text fit, and is every sentence still clear?
3. Tap ☢️ Write on a film with several sections. After Accept, is any section empty?

**Tested now**
- On the PC: an answer with "-" or blank sections gives no empty section; as many sections as yours keeps each section, its takes and its slide; an empty intro stays the intro; blank lines inside one section keep it one section. In headless Chrome with a stub phone: the Cut request names the seconds and the words, the Write request asks for one section per section, the empty sections are counted and left out on Accept.

**Not tested**
- No real call to Gemini was made: whether Gemini keeps to the length and to your sections on your phone is not known yet.
