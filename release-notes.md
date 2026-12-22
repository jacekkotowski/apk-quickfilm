## QuickFilm 0.47: ☢️ Cut's length is checked, a busy Gemini is asked again

- **The app counts the words of Cut's answer.** Over the target, it asks Gemini once more with the cut text and how many words over it still is. If it is still over, the message says "Asked twice; still over the target by N words". Never a third time.
- **Gemini "high demand" (HTTP 503) is asked again**, up to twice, 3 seconds apart. In the live tests it came back on about 1 request in 4, and the button then looked broken.

Tested against the real Gemini (gemini-3.5-flash-lite, your paste): 3 min: 266 words, asked again, 252 (fits 265). 1 min: 168, asked again, 54 (fits 88; it cut more than needed). Not tested on a phone.
