package pl.quickfilm;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** PC tests for 0.29 proper: his words timed (0.72: TinyASR, Asr and Align), captions and slide steps on those times.
 *  Synthetic data only. Each test's name is a sentence that must be true. */
public class WordsT {
    static int pass = 0, fail = 0;
    static void ok(String sentence, boolean cond, Object detail) {
        if (cond) pass++; else { fail++; System.out.println("FAIL " + sentence + " -> " + detail); }
    }
    static Words.W w(String t, double s, double e) { return new Words.W(t, s, e); }
    static List<double[]> spans(double... a) { List<double[]> l = new ArrayList<>(); for (int i = 0; i + 1 < a.length; i += 2) l.add(new double[] { a[i], a[i + 1] }); return l; }

    public static void main(String[] args) throws Exception {
        // ---- the desktop's snap_to_pauses (film/ffilm/voice.py), same numbers ----
        List<Words.W> sn = Words.snap(Arrays.asList(w("Hello", 0.0, 0.9), w("world", 1.0, 1.4)), spans(0.0, 0.5));
        ok("a window's first word, put at 0 by the alignment, moves to where the pause before it ends", Math.abs(sn.get(0).s - 0.5) < 1e-9, sn.get(0));
        ok("a word not touching a pause keeps its start", Math.abs(sn.get(1).s - 1.0) < 1e-9, sn.get(1));
        List<Words.W> sn2 = Words.snap(Arrays.asList(w("a", 1.0, 1.1), w("b", 1.2, 1.5)), spans(0.9, 1.15));
        ok("a word that ends inside the pause was said before it and does not move", Math.abs(sn2.get(0).s - 1.0) < 1e-9, sn2.get(0));
        List<Words.W> sn3 = Words.snap(Arrays.asList(w("a", 1.0, 2.0), w("b", 1.1, 2.5)), spans(0.9, 1.3));
        ok("a word never moves onto the next word's start", Math.abs(sn3.get(0).s - 1.0) < 1e-9, sn3.get(0));
        List<Words.W> sn4 = Words.snap(Arrays.asList(w("a", 0.8, 2.0)), spans(1.0, 1.3));
        ok("a word up to 0.25 s ahead of a pause moves to its end", Math.abs(sn4.get(0).s - 1.3) < 1e-9, sn4.get(0));
        List<Words.W> sn5 = Words.snap(Arrays.asList(w("a", 0.7, 2.0)), spans(1.0, 1.3));
        ok("a word more than 0.25 s ahead of a pause stays", Math.abs(sn5.get(0).s - 0.7) < 1e-9, sn5.get(0));

        // ---- from the take's clock to the section's clock: pauses cut (Tighten), then faster (Speed) ----
        List<double[]> cuts = spans(2.0, 3.0, 5.0, 5.5);
        ok("a time before any cut only gets faster", Math.abs(Words.toSection(1.0, cuts, 1.25) - 0.8) < 1e-9, Words.toSection(1.0, cuts, 1.25));
        ok("a time after a cut loses the cut's length", Math.abs(Words.toSection(4.0, cuts, 1.0) - 3.0) < 1e-9, Words.toSection(4.0, cuts, 1.0));
        ok("a time after two cuts loses both", Math.abs(Words.toSection(6.0, cuts, 1.25) - 4.5 / 1.25) < 1e-9, Words.toSection(6.0, cuts, 1.25));
        ok("a time inside a cut goes to the join", Math.abs(Words.toSection(2.5, cuts, 1.0) - 2.0) < 1e-9, Words.toSection(2.5, cuts, 1.0));

        // ---- his words with their times ----
        String text = "Ninety-five percent accurate. Sounds good, right?";
        List<Words.W> raw = Arrays.asList(w("Ninety-five", 0.0, 0.6), w("percent", 0.6, 1.0), w("accurate.", 1.0, 1.6),
            w("Sounds", 3.0, 3.6), w("good,", 3.6, 3.9), w("right?", 3.9, 4.3));
        Words.Timed t = Words.timed(raw, text, spans(0.0, 0.3, 1.6, 3.1), spans(2.0, 2.9), 1.25);
        ok("each of his words keeps its spelling from his text", t != null && t.words.equals(Arrays.asList("Ninety-five", "percent", "accurate.", "Sounds", "good,", "right?")), t == null ? null : t.words);
        ok("his first word starts where the silence before it ends, on the section's clock", t != null && Math.abs(t.s[0] - 0.3 / 1.25) < 1e-9, t == null ? null : t.s[0]);
        ok("a word Whisper started inside a pause starts at its end, less the shortened pause, 1.25 times sooner", t != null && Math.abs(t.s[3] - (3.1 - 0.9) / 1.25) < 1e-9, t == null ? null : t.s[3]);
        ok("Whisper's words not matching his word count give no times (the letters rule is used)", Words.timed(raw.subList(0, 5), text, spans(), spans(), 1.0) == null, "");

        // ---- captions on the word times ----
        List<String> lines = Captions.lines(text);
        List<Captions.Cap> caps = Captions.timed(lines, t, 120);
        ok("there is a caption per line of his text", caps.size() == 2, caps);
        ok("a caption starts 0.1 s before its first word", caps.size() == 2 && caps.get(1).from == (int) Math.round((t.s[3] - Captions.LEAD) * Cut.FPS), caps);
        ok("a caption's text is his line, word for word", caps.size() == 2 && caps.get(0).text.equals("Ninety-five percent accurate."), caps);
        ok("a caption stays until 0.3 s after its last word unless the next one starts", caps.size() == 2 && caps.get(0).to == (int) Math.round((t.e[2] + Captions.TAIL) * Cut.FPS), caps);

        // ---- 0.33: the word being said is lit, as the desktop's render.lit_word ----
        Captions.Cap c1 = caps.get(1);   // "Sounds good, right?"
        int beforeFirst = (int) Math.floor(t.s[3] * Cut.FPS) - 1;
        ok("before a caption's first word starts, no word is lit", Captions.lit(c1, beforeFirst) == -1, Captions.lit(c1, beforeFirst));
        int onSecond = (int) Math.ceil(t.s[4] * Cut.FPS);
        ok("from a word's start until the next word starts, that word is lit", Captions.lit(c1, onSecond) == 1, Captions.lit(c1, onSecond));
        ok("after the last word starts, the last word stays lit", Captions.lit(c1, c1.to - 1) == 2, Captions.lit(c1, c1.to - 1));
        ok("a caption's word times are its own words' starts", caps.get(0).words != null && caps.get(0).words.length == 3 && Math.abs(caps.get(0).words[1] - t.s[1]) < 1e-9, caps.get(0).words == null ? null : Arrays.toString(caps.get(0).words));
        List<Captions.Cap> capsLetters = Captions.place(lines, null, 120);
        ok("a caption laid by letters lights no word (the desktop lights only heard words)", Captions.lit(capsLetters.get(0), 60) == -1, Captions.lit(capsLetters.get(0), 60));
        Captions.Cap odd = new Captions.Cap("one two three four", 0, 48, new double[] { 0.0, 1.0 });
        ok("when the shown words outnumber the timed ones, the light moves through them in proportion", Captions.lit(odd, 0) == 0 && Captions.lit(odd, 30) == 2, Captions.lit(odd, 0) + " " + Captions.lit(odd, 30));
        ok("a lit word's letters are found in its caption", Arrays.equals(Captions.wordSpan("Sounds good, right?", 1), new int[] { 7, 12 }), Arrays.toString(Captions.wordSpan("Sounds good, right?", 1)));
        ok("a word number past the caption's words has no letters", Captions.wordSpan("Sounds good", 2) == null, "");

        // ---- slide steps on the first words of each step ----
        List<String> texts = Arrays.asList("", "ninety-five percent", "Sounds good");
        List<String> missing = new ArrayList<>();
        int[] st = Slides.starts(texts, null, 120, t, missing);
        ok("a step starts 0.1 s before its first word is said", st[2] == (int) Math.round((t.s[3] - Captions.LEAD) * Cut.FPS), Arrays.toString(st));
        ok("case and punctuation do not stop a step's words being found", st[1] == Math.max(0, (int) Math.round((t.s[0] - Captions.LEAD) * Cut.FPS)) || st[1] == (int) Math.ceil(Slides.fadeFrames()), Arrays.toString(st));
        ok("every step found means nothing to report", missing.isEmpty(), missing);
        List<String> miss2 = new ArrayList<>();
        int[] st2 = Slides.starts(Arrays.asList("", "something else entirely", "Sounds good"), null, 120, t, miss2);
        ok("a step whose words he did not say is reported by its text", miss2.size() == 1 && miss2.get(0).contains("something else"), miss2);
        ok("the steps after a missing one are still found", st2[2] == (int) Math.round((t.s[3] - Captions.LEAD) * Cut.FPS), Arrays.toString(st2));
        int[] st3 = Slides.starts(texts, null, 120, null, new ArrayList<>());
        ok("without word times the steps are timed by letters, as before", Arrays.equals(st3, Slides.starts(texts, null, 120)), Arrays.toString(st3));

        // ---- 0.30: a code board's pan centred on B's first words, their time from Whisper ----
        Slides.Info board = new Slides.Info(); board.kind = "code"; board.steps = 1; board.columns = true;
        board.texts.add(text); board.parts.add("Ninety-five percent accurate."); board.parts.add("Sounds good, right?");
        List<String> cm = new ArrayList<>();
        ok("the pan is centred on the first word of B's part of his words, at its Whisper time", Math.abs(Slides.crossAt(board, null, 120, t, cm) - t.s[3]) < 1e-9 && cm.isEmpty(), Slides.crossAt(board, null, 120, t, cm));
        ok("without word times the pan is centred where B's share of the letters of his speech begins",
            Math.abs(Slides.crossAt(board, null, 120, null, new ArrayList<>()) - Captions.share(board.parts, null, 120)[0][1]) < 1e-9, Slides.crossAt(board, null, 120, null, new ArrayList<>()));
        Slides.Info other = new Slides.Info(); other.kind = "code"; other.steps = 1; other.columns = true;
        other.texts.add(text); other.parts.add("Ninety-five"); other.parts.add("something else entirely");
        List<String> cm2 = new ArrayList<>();
        double byLetters = Slides.crossAt(other, null, 120, t, cm2);
        ok("B's words not among his timed words: the pan goes by letters, and the made film says so",
            Math.abs(byLetters - Captions.share(other.parts, null, 120)[0][1]) < 1e-9 && cm2.size() == 1 && cm2.get(0).contains("something else"), byLetters + " " + cm2);
        Slides.Info clock = new Slides.Info(); clock.kind = "code"; clock.steps = 1; clock.columns = true; clock.texts.add(text);
        ok("a board without his two parts has no cross word: the camera pans by the clock", Double.isNaN(Slides.crossAt(clock, null, 120, t, new ArrayList<>())), "");

        // ---- 0.31.2: word times only where the take holds speech (the emulator's silent take got steps at frames 0, 10, 133, 134) ----
        boolean[] talk = new boolean[100];   // 2 s in 20 ms frames, speech from 0.5 s to 1.5 s
        for (int f = 25; f < 75; f++) talk[f] = true;
        List<Words.W> inside = Arrays.asList(w("one", 0.5, 0.8), w("two", 0.9, 1.2), w("three", 1.2, 1.5));
        List<Words.W> outside = Arrays.asList(w("one", 0.0, 0.1), w("two", 0.1, 0.2), w("three", 1.9, 2.0));
        ok("word times on a take with no speech are not used", !Words.onSpeech(inside, null), "");
        ok("word times that sit on the take's speech are used", Words.onSpeech(inside, talk), "");
        ok("word times that mostly sit outside the take's speech are not used", !Words.onSpeech(outside, talk), "");
        List<Words.W> edge = Arrays.asList(w("one", 0.35, 0.45), w("two", 0.9, 1.2), w("three", 1.55, 1.65));
        ok("a word up to 0.2 s beside the speech still counts as on it", Words.onSpeech(edge, talk), "");
        ok("no words are not on speech", !Words.onSpeech(new ArrayList<Words.W>(), talk), "");

        // ---- the file beside the take ----
        File root = Files.createTempDirectory("qfw").toFile();
        File d = Takes.dir(root, "f1", "s1"); d.mkdirs();
        File wav = new File(d, "take2.wav"); Files.write(wav.toPath(), new byte[100]);
        Files.write(new File(d, "pick.txt").toPath(), "take2".getBytes(StandardCharsets.UTF_8));
        ok("a take with no word times needs them", Words.state(root, "f1", "s1", text).equals("needed"), Words.state(root, "f1", "s1", text));
        String json = "{\"take\":\"take2\",\"text\":\"" + text + "\",\"model\":\"base\",\"words\":[{\"w\":\"Ninety-five\",\"s\":0,\"e\":0.6}]}";
        String r = Words.save(root, "f1", "s1", json);
        ok("the word times are saved beside the picked take", new File(d, "words-take2.json").isFile(), r);
        ok("saved word times for the same take and text are current", Words.state(root, "f1", "s1", text).equals("current"), Words.state(root, "f1", "s1", text));
        ok("changing his text makes the word times old", Words.state(root, "f1", "s1", text + " More.").equals("needed"), "");
        ok("word times for a take that is not the picked one are refused", Words.save(root, "f1", "s1", json.replace("take2", "take1")).startsWith("error:"), "");
        ok("the words read back are the ones saved", Words.read(d, "take2", text) != null && Words.read(d, "take2", text).get(0).w.equals("Ninety-five"), "");
        ok("a section without a take has no word times to make", Words.state(root, "f1", "s9", text).equals("no take"), Words.state(root, "f1", "s9", text));
        ok("a section without words has no word times to make", Words.state(root, "f1", "s1", "  ").equals("no text"), "");

        // ---- 0.72: TinyASR's words, his text laid on them ----
        List<Words.W> hp = Asr.parse("[{\"text\":\"So,\",\"start\":0.32,\"end\":0.5},{\"text\":\"\\\"fifty\\\"\",\"start\":0.6,\"end\":0.9}][{\"text\":\"\\n\\n\",\"start\":1,\"end\":1},{\"text\":\"caf\\u00e9\",\"start\":1.2,\"end\":1.5}]");
        ok("TinyASR's JSON read: escapes kept, empty words left out", hp.size() == 3 && hp.get(1).w.equals("\"fifty\"") && hp.get(2).w.equals("café") && hp.get(2).s == 1.2, hp);
        List<String> mine = Words.split("So 50 percent of the café, said Ann.");
        List<Words.W> heard = Arrays.asList(w("so", 0.40, 0.6), w("fifty", 0.70, 1.0), w("percent", 1.09, 1.5), w("off", 1.6, 1.7), w("the", 1.75, 1.85), w("cafe", 1.9, 2.3), w("said", 3.0, 3.2), w("an", 3.3, 3.6));
        List<Words.W> al = Align.his(mine, heard);
        ok("the words stay his, spelt as he wrote them", al != null && al.size() == 8 && al.get(1).w.equals("50") && al.get(5).w.equals("café,") && al.get(7).w.equals("Ann."), al);
        ok("a word heard right takes TinyASR's time, 0.09 s earlier", al != null && Math.abs(al.get(2).s - 1.0) < 1e-9 && Math.abs(al.get(2).e - 1.5) < 1e-9, al);
        ok("a misheard word (50 as fifty) takes the time of the word in its place", al != null && Math.abs(al.get(1).s - 0.61) < 1e-9, al);
        List<Words.W> gap = Align.his(Words.split("one two three four five"), Arrays.asList(w("one", 1.09, 1.3), w("two", 1.39, 1.6), w("five", 3.09, 3.3)));
        ok("words not heard share the time between their neighbours by letters", gap != null && Math.abs(gap.get(2).s - 1.6) < 1e-9 && Math.abs(gap.get(3).s - (1.6 + 1.4 * 5 / 9)) < 1e-3 && Math.abs(gap.get(4).s - 3.0) < 1e-9, gap);
        ok("too few of his words heard gives no times (the letters rule is used)", Align.his(Words.split("one two three four five"), Arrays.asList(w("won", 1, 1.2), w("too", 1.3, 1.5))) == null, "");
        ok("nothing heard gives no times", Align.his(mine, new ArrayList<Words.W>()) == null, "");
        boolean up = true; for (int i = 1; al != null && i < al.size(); i++) up &= al.get(i).s >= al.get(i - 1).s;
        ok("the starts never go back", up, al);
        short[] tone = new short[48000]; for (int i = 0; i < tone.length; i++) tone[i] = (short) (16000 * Math.sin(2 * Math.PI * 1000 * i / 48000.0) + 16000 * Math.sin(2 * Math.PI * 12000 * i / 48000.0));
        float[] t16 = Words.to16k(tone); double p1 = 0, cross = 0;
        for (int i = 100; i < t16.length - 100; i++) { p1 += t16[i] * t16[i]; cross += t16[i] * Math.sin(2 * Math.PI * 1000 * i / 16000.0); }
        double kept = 2 * cross * cross / (t16.length - 200) / p1;
        ok("48 kHz to 16 kHz: a third of the samples, 1 kHz kept, 12 kHz taken out", t16.length == 16000 && kept > 0.98, kept);
        { // the whole step on a take, with a stand-in for TinyASR
            File d2 = Takes.dir(root, "f1", "s2"); d2.mkdirs();
            Tighten.write(new File(d2, "take1.wav"), new short[48000 * 2], 48000);
            final String[] hint = {null}; final int[] got = {0};
            String mr = Words.make(root, "f1", "s2", "Hello there, world.", (x, n, tx) -> { hint[0] = tx; got[0] = n; return Arrays.asList(w("hello", 0.5, 0.8), w("there", 0.9, 1.2), w("world", 1.3, 1.7)); });
            List<Words.W> back = Words.read(d2, "take1", "Hello there, world.");
            ok("make: the take reaches TinyASR at 16 kHz with his text as the hint", got[0] == 32000 && "Hello there, world.".equals(hint[0]), got[0] + " " + hint[0]);
            ok("make: his words saved with their times beside the take, current for Maker", !mr.startsWith("error:") && back != null && back.size() == 3 && back.get(1).w.equals("there,") && Math.abs(back.get(1).s - 0.81) < 1e-9
                && Words.state(root, "f1", "s2", "Hello there, world.").equals("current"), mr + " " + back);
            ok("make without a take says so", Words.make(root, "f1", "s9", "Hi", (x, n, tx) -> null).startsWith("error:"), "");
            ok("make with nothing heard says so", Words.make(root, "f1", "s2", "Hello there, world.", (x, n, tx) -> new ArrayList<Words.W>()).startsWith("error:"), "");
        }

        System.out.println("WordsT: " + pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
