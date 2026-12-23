## QuickFilm 0.56: a false slide can no longer be accepted

- **The app now does the sum itself.** With gemini-3.5-flash-lite a slide saying "1 / 1,024 = 1,024" could be accepted. Now "Accept slide" stays closed and the reason is shown: "1 / 1,024" makes 0.000977, not 1,024. Rounding is allowed (2 / 3 = 0.67, ≈ 125), and %, "5 % of 1,200" and "1 in 1,024" are understood.
- Also refused: a formula that already holds its result (it would be shown twice), two dials with the same value (50 % against 50 %), a common answer that equals the truth, and a calculation row such as "300 × 4 = 1,300".
- A false slide you accepted before is not drawn any more; its section shows the text card. The film is still made, and the slide is named under it with the reason.
- A slide that cannot be drawn no longer stops the slides after it, or the film.

Not judged: a formula with words or units inside ("drift = wind × lag", "50 cm × 10"), and whether the picture fits what you mean. Read each slide before you accept it.

Not tested on a phone.
