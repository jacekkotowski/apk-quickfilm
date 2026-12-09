## QuickFilm 0.20: ☢️ Code writes a code slide from your words

**What is new**
- A section with Slide: Code has a button **☢️ Code <section>** under its fields. Gemini reads that section's text (sent word for word, never changed) and the code you already typed in A and B, and suggests:
  - **A** and **B**: code, 3 to 6 lines each, at most 18 characters a line;
  - **the word where B begins**: one word copied from your text.
- The suggestion is only shown, with what Gemini says it changed. **Accept code <section>** puts it in A, B and the word; **Reject code <section>** leaves them as they were.
- Accept is closed when a line is over 18 characters (the line is named, never cut) or the word is not in your text after its first word (B would never appear). Then Reject, or ask again.
- It uses the prompt "columns" (Settings: your saved version wins; Restore original brings back the app's).

**Try on the phone**
1. Install over 0.19 (same key).
2. A voice section with two steps in its words ("First a loop ... Then one vector call ..."). Slide: Code, leave A and B empty, tap ☢️ Code. Is the code clear, are the lines short, is the word one you say where B begins? Accept, Save, look at the preview.
3. Type your own A, tap ☢️ Code again: does Gemini keep your code?

**Tested now**
- On the PC: the request (the columns prompt without its own INPUT template, your text, a schema of only changed / a / b / cross_word, all required) and the answer (fences removed, a long line passed on whole, no A or B refused) (AiT, 8 new); the check before Accept (5 new); the Write screen with a stub phone: the request carries your text and your code, Accept fills the fields and leaves your text, a long line and a missing word close Accept, Reject keeps the fields (slides_test, 14 new). Whole PC suite green.

**Not tested**
- A real Gemini call with this request: what Gemini writes, and whether it keeps lines to 18 characters (needs your key; not in the CI).
- On a phone at all.

0.19 (still in this version): Code, Chart and Diagram slides drawn. 0.18: a film with music no longer runs out of memory.
