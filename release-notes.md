## QuickFilm 0.55: your prompts are easier to edit; a new ☢️ Slides prompt

- **Edit prompts** is now beside ☢️ Write, ☢️ Cut and ☢️ Slides on the Write page (and in Settings, as before). Each prompt carries the name of its button; ☢️ Code's is there too. Change the text and tap Save prompt; changes are also saved when you open another prompt or leave the page. Your version is used from then on. **Restore original** brings the app's back.
- **The ☢️ Slides prompt is rewritten**: the rules that get a slide refused come first, then a table for choosing the picture, then one complete example for each kind of picture. New: the last day of a series told over several sections may gather the whole series on one slide.

Measured with gemini-3.5-flash-lite (2026-12-23), one answer each, old prompt against new: coffee 0 of 7 slides could be accepted, now 4 of 7; coin 4 of 6 with two of them wrong, now 3 of 6, all true; flood 0 of 7, now 1 of 7. The last change to the calculation example came after these runs. gemini-3.5-flash, the app's default model, did not answer a Slides request that evening (nothing in 4 minutes, twice; the app stops waiting after 2), so the new prompt is not yet seen with it.

If you saved your own ☢️ Slides prompt before, it still wins: open it and tap Restore original to get the new one.

Not tested on a phone.
