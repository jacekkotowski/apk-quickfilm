## QuickFilm 0.57: when Flash is busy, Flash-Lite answers

- **One other model is asked, once.** When gemini-3.5-flash is busy, gives no answer within 2 minutes, or has used up its free limit, the app sends the same request to gemini-3.5-flash-lite, one time. While it waits, the page says so. This holds for ☢️ Write, Cut, Slides and Code.
- **You see who answered.** The first line of every answer names the model that wrote it, as Google reports it: "gemini-3.5-flash was busy. Answered by gemini-3.5-flash-lite." Google can answer with a newer model than the one asked for; then both names are shown.
- The app no longer repeats a request to a busy model.
- **Write, Cut and Code have new prompts**, built as Google's guide advises: what must hold first, short, then whole examples of the answer. Cut's examples show one script over its target and one that already fits; Code's keep 18 characters a line and a cross word from your text.

If you saved your own version of a prompt, the app keeps using yours: "Restore original" in Settings brings the new one.

Flash-Lite makes more mistakes than Flash: read its answer before you accept it. The new prompts were checked against the app's rules, not on Gemini, and nothing was tested on a phone.
