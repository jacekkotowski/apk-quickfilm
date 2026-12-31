package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 0.29: when each of his words is said. Since 0.72 TinyASR hears the picked take and his written text is laid on what it heard
 * (make, Asr, Align; 0.29 to 0.71: Whisper base in the page, align mode); the times are saved beside the take as words-takeN.json
 * {take, text, model, words: [{w, s, e}]}, seconds on the take's own clock. Maker moves them onto the section's clock
 * (pauses cut by Tighten, then Speed) after snapping each start to the pause before it, as the desktop does
 * (film/ffilm/voice.py snap_to_pauses: a pause is 0.2 s of quiet by ingest's detector = Tighten.quiet; a start up to
 * 0.25 s ahead of a pause moves to its end). Not measured on a phone.
 * No Android imports: tested on the PC (tests/WordsT.java).
 */
final class Words {
    private Words() {}

    static final double SNAP_PAUSE = 0.2, SNAP_BEFORE = 0.25;

    static final class W {
        final String w; final double s, e;
        W(String w, double s, double e) { this.w = w; this.s = s; this.e = e; }
        @Override public String toString() { return w + " " + s + "-" + e; }
    }

    /** His words (spelt as in his text) with start and end in seconds from the section's start in the film. */
    static final class Timed {
        final List<String> words; final double[] s, e;
        Timed(List<String> words, double[] s, double[] e) { this.words = words; this.s = s; this.e = e; }
    }

    static File file(File sectionDir, String take) { return new File(sectionDir, "words-" + take + ".json"); }

    /** His text as words, split on white space as Captions.lines and the page's align both do. */
    static List<String> split(String text) {
        List<String> out = new ArrayList<>();
        if (text == null) return out;
        for (String x : text.trim().split("\\s+")) if (!x.isEmpty()) out.add(x);
        return out;
    }

    /** "no text", "no take", "current" (times for the picked take and this text), or "needed". */
    static String state(File root, String filmId, String key, String text) {
        if (split(text).isEmpty()) return "no text";
        File d = Takes.dir(root, filmId, key);
        String t = d == null || !d.isDirectory() ? "" : Takes.picked(d);
        if (t.isEmpty() || !new File(d, t + ".wav").isFile()) return "no take";
        return read(d, t, text) != null ? "current" : "needed";
    }

    /** Saves the page's JSON beside the picked take. Returns the path or "error:...". */
    static String save(File root, String filmId, String key, String json) {
        File d = Takes.dir(root, filmId, key);
        if (d == null || !d.isDirectory()) return "error:no such section";
        Map<String, Object> m;
        try { m = Json.obj(Json.parse(json)); } catch (RuntimeException e) { return "error:not JSON"; }
        if (m == null || parseWords(m) == null) return "error:not {take, text, words}";
        String take = Json.str(m, "take");
        if (!take.equals(Takes.picked(d))) return "error:" + take + " is not the picked take";
        File f = file(d, take), part = new File(d, f.getName() + ".part");
        try {
            try (FileOutputStream o = new FileOutputStream(part)) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
            if (f.exists() && !f.delete()) return "error:cannot replace " + f.getName();
            if (!part.renameTo(f)) return "error:cannot write " + f.getName();
        } catch (IOException e) { return "error:" + e.getMessage(); }
        return f.getPath();
    }

    /** What hears the words of a take: TinyASR (Asr.Model) on the phone, a stand-in in the tests. 16 kHz sound, his text as a hint. */
    interface Engine { List<W> heard(float[] x, int n, String text) throws IOException; }

    /**
     * 0.72: his words timed by TinyASR on the picked take (48 kHz, brought to 16 kHz), his own text laid on what it heard (Align), saved
     * as the page's Whisper saved them (0.29 to 0.71). Returns the path, or "error:...".
     */
    static String make(File root, String filmId, String key, String text, Engine e) {
        List<String> mine = split(text);
        if (mine.isEmpty()) return "error:no text";
        File d = Takes.dir(root, filmId, key);
        String take = d == null || !d.isDirectory() ? "" : Takes.picked(d);
        if (take.isEmpty() || !new File(d, take + ".wav").isFile()) return "error:no picked take";
        try {
            long t0 = System.nanoTime();
            float[] x = to16k(Tighten.read(new File(d, take + ".wav")));
            List<W> ws = Align.his(mine, e.heard(x, x.length, String.join(" ", mine)));
            if (ws == null) return "error:too few of your words were heard";
            StringBuilder j = new StringBuilder("{\"take\":").append(quote(take)).append(",\"text\":").append(quote(text))
                .append(",\"model\":\"tinyasr\",\"audio\":").append(String.format(Locale.ROOT, "%.3f", x.length / 16000.0))
                .append(",\"ms\":{\"total\":").append((System.nanoTime() - t0) / 1_000_000).append("},\"words\":[");
            for (int i = 0; i < ws.size(); i++) {
                W w = ws.get(i);
                j.append(i > 0 ? "," : "").append("{\"w\":").append(quote(w.w)).append(String.format(Locale.ROOT, ",\"s\":%.3f,\"e\":%.3f}", w.s, w.e));
            }
            return save(root, filmId, key, j.append("]}").toString());
        } catch (IOException | RuntimeException ex) { return "error:" + ex.getMessage(); }
    }

    private static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20) b.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    /** 48 kHz to 16 kHz for TinyASR: a windowed-sinc low-pass at 7 kHz (63 taps), then every third sample. */
    static float[] to16k(short[] x) {
        final int TAPS = 63, H = TAPS / 2; double[] h = new double[TAPS]; double sum = 0;
        for (int i = 0; i < TAPS; i++) {
            double t = i - H, fc = 7000.0 / 48000;
            h[i] = (t == 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * t) / (Math.PI * t)) * (0.42 - 0.5 * Math.cos(2 * Math.PI * i / (TAPS - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (TAPS - 1)));
            sum += h[i];
        }
        float[] y = new float[x.length / 3];
        for (int k = 0; k < y.length; k++) {
            double acc = 0; int c = 3 * k;
            for (int i = 0; i < TAPS; i++) { int q = c + i - H; if (q >= 0 && q < x.length) acc += h[i] * x[q]; }
            y[k] = (float) (acc / sum / 32768.0);
        }
        return y;
    }

    /** The saved words of this take, or null when there are none, they are older than the take, or for another text. */
    static List<W> read(File sectionDir, String take, String text) {
        File f = file(sectionDir, take), wav = new File(sectionDir, take + ".wav");
        if (!f.isFile() || (wav.isFile() && f.lastModified() < wav.lastModified())) return null;
        try {
            Map<String, Object> m = Json.obj(Json.parse(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8)));
            if (m == null || !split(Json.str(m, "text")).equals(split(text))) return null;
            return parseWords(m);
        } catch (IOException | RuntimeException e) { return null; }
    }

    private static List<W> parseWords(Map<String, Object> m) {
        List<Object> l = Json.list(m.get("words"));
        if (l == null) return null;
        List<W> out = new ArrayList<>();
        for (Object o : l) {
            Map<String, Object> x = Json.obj(o);
            if (x == null || !(x.get("s") instanceof Double) || !(x.get("e") instanceof Double)) return null;
            out.add(new W(Json.str(x, "w"), (Double) x.get("s"), (Double) x.get("e")));
        }
        return out;
    }

    /** The desktop's snap_to_pauses: copies of the words, each starting where the pause before it ends. */
    static List<W> snap(List<W> words, List<double[]> pauses) {
        List<W> out = new ArrayList<>();
        for (int i = 0; i < words.size(); i++) {
            W w = words.get(i);
            double nxt = i + 1 < words.size() ? words.get(i + 1).s : Double.POSITIVE_INFINITY;
            for (double[] p : pauses) {
                if (p[0] - SNAP_BEFORE <= w.s && w.s < p[1] && w.e > p[1] && p[1] < nxt) { w = new W(w.w, p[1], w.e); break; }
            }
            out.add(w);
        }
        return out;
    }

    /** The pauses of 0.2 s or more in a take (ingest's detector, as Tighten). */
    static List<double[]> pauses(short[] pcm, int fs) { return Tighten.quiet(Tighten.levels(pcm, fs), SNAP_PAUSE); }

    /** A time on the take's clock on the section's: the cut stretches before it removed (inside one: its join), then sped up. */
    static double toSection(double t, List<double[]> cuts, double speed) {
        double removed = 0;
        for (double[] c : cuts) {
            if (c[1] <= t) removed += c[1] - c[0];
            else if (c[0] < t) { t = c[0]; break; }
        }
        return (t - removed) / (speed > 0 ? speed : 1);
    }

    /**
     * His words with their times on the section's clock, or null when the saved words do not match his word for word
     * in number (then the letters rule is used, as before 0.29).
     */
    static Timed timed(List<W> raw, String text, List<double[]> pauses, List<double[]> cuts, double speed) {
        List<String> mine = split(text);
        if (raw == null || raw.isEmpty() || raw.size() != mine.size()) return null;
        List<W> sn = snap(raw, pauses);
        double[] s = new double[sn.size()], e = new double[sn.size()];
        for (int i = 0; i < sn.size(); i++) {
            s[i] = toSection(sn.get(i).s, cuts, speed);
            e[i] = Math.max(s[i], toSection(sn.get(i).e, cuts, speed));
        }
        return new Timed(mine, s, e);
    }

    /** How far from the take's speech a word's middle may be and still count as said there (s). */
    static final double ON_SPEECH = 0.2;

    /**
     * 0.31.2: whether Whisper's words sit on the take's speech (Captions.speech, 20 ms flags on the take's clock): more
     * than half of the words have their middle within ON_SPEECH of a speech frame. False with no speech at all: on a
     * silent take (the emulator's) the alignment still returns his words, at times that mean nothing.
     */
    static boolean onSpeech(List<W> raw, boolean[] speech) {
        if (raw == null || raw.isEmpty() || speech == null) return false;
        double fr = Captions.MS / 1000.0;
        int on = 0;
        for (W w : raw) {
            double mid = (w.s + w.e) / 2;
            int a = Math.max(0, (int) Math.floor((mid - ON_SPEECH) / fr)), b = Math.min(speech.length - 1, (int) Math.floor((mid + ON_SPEECH) / fr));
            for (int f = a; f <= b; f++) if (speech[f]) { on++; break; }
        }
        return 2 * on > raw.size();
    }

    /** A word for matching: lower case, letters and digits only. */
    static String norm(String w) {
        StringBuilder b = new StringBuilder();
        String l = w.toLowerCase(Locale.ROOT);
        for (int i = 0; i < l.length(); ) { int c = l.codePointAt(i); if (Character.isLetterOrDigit(c)) b.appendCodePoint(c); i += Character.charCount(c); }
        return b.toString();
    }

    /**
     * Where a step's text starts in his words, from index `from` on: the first place where its first three words (or
     * all of them, if fewer) follow one another; failing that, its first two; failing that, its first word if it has
     * 4 letters or more. -1 when not found.
     */
    static int find(List<String> mine, String stepText, int from) {
        List<String> want = new ArrayList<>();
        for (String x : split(stepText)) { String n = norm(x); if (!n.isEmpty()) want.add(n); }
        if (want.isEmpty()) return -1;
        List<String> have = new ArrayList<>();
        for (String x : mine) have.add(norm(x));
        for (int k = Math.min(3, want.size()); k >= 1; k--) {
            if (k == 1 && want.get(0).length() < 4) break;
            for (int i = Math.max(0, from); i + k <= have.size(); i++) {
                boolean all = true;
                for (int j = 0; j < k && all; j++) all = have.get(i + j).equals(want.get(j));
                if (all) return i;
            }
        }
        return -1;
    }
}
