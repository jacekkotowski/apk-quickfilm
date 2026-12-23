## QuickFilm 0.54: ☢️ Cut leaves a script that fits alone; clearer rules for ☢️ Slides and ☢️ Write

Only the three prompts changed. Each new rule answers a fault seen in a real answer from gemini-3.5-flash-lite (2026-12-23; gemini-3.5-flash was busy all day):

- **☢️ Cut** shortened the coin script from 78 to 56 words although 88 were allowed, and turned "about one of them will get ten heads" into "one will get ten heads". Now: a script that fits comes back unchanged, a long one is cut only until it fits, and words such as "about" and "not" stay.
- **☢️ Slides**: 0 of 7 slides could be accepted on the coffee script, 4 of 6 on the coin script. Now the prompt counts the steps for each picture, asks for no picture where there is one number alone, and wants labels in the language of your text (it had written "1000 osób" for an English film), a formula without its result inside, a result that is true ("1 / 1,024 = 1,024" was offered), and two different values on the two dials.
- **☢️ Write** changed "times" to "multiplied by" in the coffee script. Now numbers and words like these are left as they are. 0.53's rule works: the empty intro and closing stayed empty on both scripts answered, and no other word was changed.

The new rules have not yet met the real Gemini: the two flood requests were refused as busy. If you saved your own version of a prompt on the phone, it still wins: Settings, Restore original.

Not tested on a phone.
