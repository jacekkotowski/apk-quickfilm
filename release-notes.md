## QuickFilm 0.72: captions closer to your voice

- **Your words are timed by TinyASR** instead of Whisper. Captions, lit words and slide steps follow your voice more closely: on a computer, nine words in ten were within 0.13 s of where they are said (Whisper: 0.24 s), and one word in fifty was off by more than a quarter of a second (Whisper: one in fourteen).
- The words in the captions are still exactly your text. TinyASR only says when each one is said; a word it hears differently takes the time of the word in its place.
- **No download for captions any more**: the model comes in the app. The old Whisper files (79 MB) are deleted from the phone.

Films you made before keep their word times; a new take or new text is timed by TinyASR.

Not tested on a phone.
