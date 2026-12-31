package pl.quickfilm;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Captions from his script, placed on the speech in his take (plan §7): no speech model. The script is split into
 * caption lines; the take's speech is found by its level; the lines are laid on the speech in order, each taking a
 * share of the speaking time by its length in letters, so a pause in his take is a gap between captions.
 * Numbers from the desktop (film/ffilm): fade 0.4 s (spec.py Caption.fade), held at most 4.5 s
 * (caption_fit.py MAX_CAPTION_SECONDS), at least 1.2 s on screen (checks.py CAPTION_MIN_READ).
 * No Android imports: tested on the PC (tests/T.java).
 */
final class Captions {
    static final int MAX_WORDS = 7;          // a line longer than this is split evenly (reasoned: two caption rows)
    static final int MS = 20;                // level is measured every 20 ms
    static final double FADE = 0.4, MAX_HOLD = 4.5, MIN_READ = 1.2, LEAD = 0.1, TAIL = 0.3;

    static final class Cap {
        final String text; final int from, to; // film frames from the section's start, to exclusive
        /** 0.33: the start of each of its words, seconds from the section's start (TinyASR since 0.72), or null (laid by letters). */
        final double[] words;
        Cap(String text, int from, int to) { this(text, from, to, null); }
        Cap(String text, int from, int to, double[] words) { this.text = text; this.from = from; this.to = to; this.words = words; }
        @Override public String toString() { return from + "-" + to + " " + text; }
    }

    /** The script as caption lines: one per sentence, a sentence over MAX_WORDS split into even parts. */
    static List<String> lines(String text) {
        List<String> out = new ArrayList<>();
        if (text == null) return out;
        String[] w = text.trim().split("\\s+");
        List<String> sentence = new ArrayList<>();
        for (int i = 0; i < w.length; i++) {
            if (w[i].isEmpty()) continue;
            sentence.add(w[i]);
            if (w[i].matches(".*[.!?…][\"'”’)]*") || i == w.length - 1) { split(sentence, out); sentence.clear(); }
        }
        return out;
    }

    private static void split(List<String> s, List<String> out) {
        int n = s.size(); if (n == 0) return;
        int parts = (n + MAX_WORDS - 1) / MAX_WORDS;
        for (int k = 0; k < parts; k++) out.add(String.join(" ", s.subList(n * k / parts, n * (k + 1) / parts)));
    }

    /**
     * Speech, one flag per 20 ms of 16-bit mono PCM, or null when the take holds no speech that stands out
     * (the loud 5 % less than 6 dB over the quiet 15 %). Gaps under 0.24 s are closed, bursts under 0.1 s dropped.
     */
    static boolean[] speech(short[] pcm, int fs) {
        int step = fs * MS / 1000, n = pcm.length / step;
        if (n == 0) return null;
        double[] db = new double[n];
        for (int f = 0; f < n; f++) {
            double s = 0; for (int i = f * step; i < (f + 1) * step; i++) s += (double) pcm[i] * pcm[i];
            db[f] = 10 * Math.log10(s / step + 1);
        }
        double[] sorted = db.clone(); Arrays.sort(sorted);
        double floor = sorted[(int) (n * 0.15)], peak = sorted[Math.min(n - 1, (int) (n * 0.95))];
        if (peak - floor < 6) return null;
        double th = floor + Math.max(6, 0.35 * (peak - floor));
        boolean[] on = new boolean[n];
        for (int f = 0; f < n; f++) on[f] = db[f] > th;
        fill(on, false, 240 / MS);   // close short gaps
        fill(on, true, 100 / MS);    // drop short bursts
        return on;
    }

    /** Turns runs of `value` shorter than `max` frames (not at the edges for gaps) into the other value. */
    private static void fill(boolean[] a, boolean value, int max) {
        int i = 0;
        while (i < a.length) {
            if (a[i] != value) { i++; continue; }
            int j = i; while (j < a.length && a[j] == value) j++;
            boolean inner = value || (i > 0 && j < a.length);
            if (j - i < max && inner) for (int k = i; k < j; k++) a[k] = !value;
            i = j;
        }
    }

    /**
     * Lays the lines on the speech. sectionFrames is the section's length in film frames (24 fps).
     * When speech is null (none found), the lines share the whole section.
     */
    static List<Cap> place(List<String> lines, boolean[] speech, int sectionFrames) {
        if (lines.isEmpty() || sectionFrames <= 0) return new ArrayList<>();
        double[][] sh = share(lines, speech, sectionFrames);
        return placeAt(lines, sh[0], sh[1], sectionFrames);
    }

    /**
     * 0.29: the lines on his words' times (Words.timed): a line from its first word's start to its last word's end,
     * then the same lead, tail, reading time and hold as the letters rule. Null when the lines do not hold exactly his
     * timed words (then the caller uses place).
     */
    static List<Cap> timed(List<String> lines, Words.Timed t, int sectionFrames) {
        if (t == null || lines.isEmpty() || sectionFrames <= 0) return null;
        double[] start = new double[lines.size()], end = new double[lines.size()];
        double[][] words = new double[lines.size()][];
        int at = 0;
        for (int i = 0; i < lines.size(); i++) {
            int n = lines.get(i).split(" ").length;
            if (at + n > t.words.size()) return null;
            start[i] = t.s[at]; end[i] = t.e[at + n - 1]; words[i] = Arrays.copyOfRange(t.s, at, at + n); at += n;
        }
        if (at != t.words.size()) return null;
        return placeAt(lines, start, end, sectionFrames, words);
    }

    /**
     * 0.33: which word of the caption is being said on frame i of the section (the desktop's render.lit_word): -1 before
     * its first word starts and for a caption with no word times. When it shows more or fewer words than were timed,
     * the light moves through it in proportion.
     */
    static int lit(Cap c, int i) {
        if (c == null || c.words == null || c.words.length == 0) return -1;
        double t = i / (double) Cut.FPS;
        if (t < c.words[0]) return -1;
        int heard = 0;
        while (heard + 1 < c.words.length && c.words[heard + 1] <= t) heard++;
        int shown = c.text.trim().isEmpty() ? 0 : c.text.trim().split("\\s+").length;
        if (shown == 0) return -1;
        if (shown == c.words.length) return heard;
        return Math.min(shown - 1, heard * shown / c.words.length);
    }

    /** 0.33: {first letter, end} of word k of a caption (words between spaces, punctuation kept), or null. */
    static int[] wordSpan(String text, int k) {
        int i = 0, n = text.length(), w = 0;
        while (i < n) {
            while (i < n && Character.isWhitespace(text.charAt(i))) i++;
            if (i >= n) break;
            int a = i; while (i < n && !Character.isWhitespace(text.charAt(i))) i++;
            if (w == k) return new int[] { a, i };
            w++;
        }
        return null;
    }

    /** Lines with the speech each one covers (seconds from the section's start) as captions on film frames. */
    private static List<Cap> placeAt(List<String> lines, double[] start, double[] end, int sectionFrames) {
        return placeAt(lines, start, end, sectionFrames, null);
    }

    private static List<Cap> placeAt(List<String> lines, double[] start, double[] end, int sectionFrames, double[][] words) {
        List<Cap> out = new ArrayList<>();
        double secs = sectionFrames / (double) Cut.FPS;
        for (int i = 0; i < lines.size(); i++) {
            double s = Math.max(0, start[i] - LEAD);
            double next = i + 1 < lines.size() ? Math.max(0, start[i + 1] - LEAD) : secs;
            double e = Math.min(next, Math.max(end[i] + TAIL, Math.min(s + MIN_READ, next)));
            if (e - s > MAX_HOLD && e > end[i]) e = Math.max(end[i], s + MAX_HOLD);
            e = Math.min(e, secs);
            int from = (int) Math.round(s * Cut.FPS), to = (int) Math.round(e * Cut.FPS);
            if (to > from) out.add(new Cap(lines.get(i), from, to, words == null ? null : words[i]));
        }
        return out;
    }

    /**
     * The share rule: the speaking moments of the section (all of it when speech is null or holds none) are shared by
     * the parts in order, each by its length in letters + 1. Returns {start, end} in seconds from the section's start.
     * Used by the captions and by the slide steps (Slides.java).
     */
    static double[][] share(List<String> parts, boolean[] speech, int sectionFrames) {
        double secs = sectionFrames / (double) Cut.FPS;
        // the speaking moments, in 20 ms steps
        List<Integer> said = new ArrayList<>();
        int steps = (int) Math.round(secs * 1000 / MS);
        for (int f = 0; f < steps; f++) if (speech == null || (f < speech.length && speech[f])) said.add(f);
        if (said.isEmpty()) for (int f = 0; f < steps; f++) said.add(f);
        if (said.isEmpty()) said.add(0);
        long total = 0; for (String l : parts) total += l.length() + 1;
        double[] start = new double[parts.size()], end = new double[parts.size()];
        long c = 0;
        for (int i = 0; i < parts.size(); i++) {
            int a = (int) (said.size() * c / total); c += parts.get(i).length() + 1;
            int b = (int) Math.max(a + 1, said.size() * c / total);
            start[i] = said.get(Math.min(a, said.size() - 1)) * MS / 1000.0;
            end[i] = (said.get(Math.min(b, said.size()) - 1) + 1) * MS / 1000.0;
        }
        return new double[][] { start, end };
    }

    /** The caption on frame i of the section and its opacity (fade in and out), or null. */
    static Cap at(List<Cap> caps, int i) {
        for (Cap c : caps) if (i >= c.from && i < c.to) return c;
        return null;
    }

    static float alpha(Cap c, int i) {
        double f = Math.max(1, Math.min(FADE * Cut.FPS, (c.to - c.from) / 3.0));
        return (float) Math.max(0, Math.min(1, Math.min((i - c.from + 1) / f, (c.to - i) / f)));
    }
}
