## QuickFilm 0.50: the better Gemini model by default

- **☢️ Write, Cut and Slides now ask gemini-3.5-flash** instead of gemini-3.5-flash-lite (your word: "Just use a better model then"). On your 326-word paste flash split the text into 18 sections and kept your words; flash-lite did not split it and invented "Hello and welcome".
- If Settings still holds gemini-3.5-flash-lite (the old default, saved with every Save), it is read as gemini-3.5-flash. Any other model you typed is kept.

**The limit (measured 2026-12-22, your key):** Google's free tier allows **20 requests a day for each model** (Gemini's own refusal: "requests per day ... Free Tier", value 20). After that every ☢️ button says "Gemini's free limit is reached for now" until the count resets (the refusal said retry in about 11 hours). A film takes about 3 requests (Write, Cut, Slides; Cut asks once more when over), so about 6 films a day.

Live test with gemini-3.5-flash on the invented texts (3 answered, 6 refused by the daily limit):
- coffee, Write: 9 sections, none of your 76 words gone, 5 words not yours (an added intro and outro), 5 words over the 1-minute budget.
- flood, Cut (1 min): 65 of 65 words kept, nothing moved between sections, fits.
- flood, Slides: 0 of 7 acceptable, every section "no recipe" (the times are spread over 3 sections; a slide may use only its own section's numbers).

Not tested on a phone.
