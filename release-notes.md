## QuickFilm 0.13: Settings, your own prompts, and Write / Cut with AI

**What is new**
- A "Settings" button on the Films screen. There you keep your Gemini API key (stored only on this phone, in the app's private storage; the page only ever sees a masked copy) and the model name (starts as the one Stash Reader uses).
- The five prompts (write, cut, evidence, columns, youtube) are listed in Settings. Tap one to edit it. "Save prompt" keeps your version on the phone; "Restore original" brings back the one that came with the app.
- On the Write screen: "Write with AI" and "Cut with AI". They send your text and the word budget to Gemini with your write or cut prompt. You first see what was changed or cut, then the new text. Your text changes only when you tap Accept; Reject leaves it as it was. No key or no internet gives one clear line.

**Try on the phone**
1. Install over 0.12 (same key).
2. Settings: paste your Gemini key, Save settings. Open write.md, add a word, Save prompt, then Restore original.
3. Open a film with some text and a 1 min or 3 min target. Tap "Cut with AI". Read the list, then Accept or Reject.

**Tested now**
- On the PC: the Gemini request (key in the header, answer shaped by the pack's schema), reading the answer, the "free limit reached" message for HTTP 429 (against a local server, never the real Gemini), the rule that your prompt wins over the app's copy and Restore brings the app's back, and the Settings and Write screens in a browser with a stand-in phone.

**Known limits**
- Not tested on your phone. The real Gemini call needs your key, and the CI cannot test it: whether Gemini accepts the answer schema and the model name is untested until you try.
- If Gemini returns a different number of sections than the film has, Accept makes the sections again from the new text (takes recorded for the old sections stay on the phone but are no longer shown on them).
- Still: no slide templates, no music, no photo moves yet.
