## QuickFilm 0.51: a slide may use numbers from the whole script

- **☢️ Slides: a number you say in one section may now appear on another section's slide** (your "Yes"). Before, "1,000" said in section 1 and used on slide 2 closed that slide ("not in your text"). A number that is in no section is still refused, and each step still comes on a word of its own section.
- The Slides prompt tells Gemini so. If you saved your own scene prompt on the phone, it still wins: Settings, Restore original, to get the new one.

Live test (coffee text, Slides): gemini-3.5-flash refused (its 20 requests for today are used up); gemini-3.5-flash-lite answered, 0 of 7 slides acceptable, none of them because of a number from another section (flash-lite gave too few steps, or a "0" not in your text). A 3.5-flash run follows when the daily limit resets.

From 0.50: ☢️ uses gemini-3.5-flash by default; Google's free tier allows 20 requests a day per model.

Not tested on a phone.
