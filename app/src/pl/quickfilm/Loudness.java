package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.util.List;

/**
 * 0.69: the finished film's loudness, as on the desktop (ai-film-lab-v2 film/ffilm/audio.py, spec.py `loudness`): the whole
 * sound, voices and music together, is brought to -14 LUFS with no peak above -1.5 dBFS. The desktop does it with ffmpeg's
 * loudnorm, which moves the level along the film; here it is one gain for the whole film and a look-ahead limiter for the
 * peaks (the rule of Limiter.java, but as fast for a long window), so his voice keeps its own loud and quiet words.
 * The peak is the largest sample, not the "true peak" between samples that loudnorm measures.
 * No Android imports: tested on the PC (MixT).
 */
final class Loudness {
    private Loudness() {}

    static final double TARGET = -14, PEAK_DB = -1.5;
    /** Not on the desktop: a film with hardly any voice is not blown up into noise. */
    static final double MAX_LIFT_DB = 15;
    /** The limiter takes a little of the gain away again: measured after it and given back, at most this many times. */
    private static final int ROUNDS = 3;

    /** The film's sound from `sound` (its parts in order), levelled, written to out; one part for Maker's sound. */
    static Cut.Part finish(List<Cut.Part> sound, File out, StringBuilder said) throws IOException {
        short[] x = level(Music.voices(sound), Cut.FS, said);
        Tighten.write(out, x, Cut.FS);
        Cut.Part p = new Cut.Part();
        p.label = "sound"; p.wav = out; p.samples = x.length; p.frames = Cut.frames(x.length);
        return p;
    }

    /** x at TARGET, as a new array; x itself when it is silent. What was done goes into `said` in words. */
    static short[] level(short[] x, int fs, StringBuilder said) {
        double was = Music.lufs(x, fs);
        if (Double.isNaN(was)) { said.append("no sound to level"); return x; }
        double gain = Math.min(MAX_LIFT_DB, TARGET - was), now = was;
        short[] y = new short[x.length];
        for (int r = 0; r < ROUNDS; r++) {
            limit(x, y, Math.pow(10, gain / 20), 32768 * Math.pow(10, PEAK_DB / 20), fs);
            now = Music.lufs(y, fs);
            double left = TARGET - now;
            if (left < 0.1 || gain >= MAX_LIFT_DB) break;
            if (r < ROUNDS - 1) gain = Math.min(MAX_LIFT_DB, gain + left);
        }
        said.append(String.format(java.util.Locale.ROOT, "%.1f LUFS, gain %.1f dB, now %.1f LUFS", was, gain, now));
        return y;
    }

    /**
     * y = x times gain, never above ceiling: 8 ms before a peak the level goes down, about 250 ms after it is back
     * (Limiter.java's numbers), y in step with x. The lowest gain in the window is kept in a queue, not searched for each sample.
     */
    static void limit(short[] x, short[] y, double gain, double ceiling, int fs) {
        int n = x.length, L = 64 * fs / 8000;
        double release = 1 - Math.exp(-1 / (0.25 * fs)), g = 1, sum = L + 1;
        double[] avg = new double[L + 1], qv = new double[L + 2];
        long[] qt = new long[L + 2];
        java.util.Arrays.fill(avg, 1);
        int head = 0, size = 0, p = 0, cap = L + 2;
        for (long t = 0; t < (long) n + L; t++) {
            double a = t < n ? Math.abs(x[(int) t] * gain) : 0, need = a > ceiling ? ceiling / a : 1;
            while (size > 0 && qv[(head + size - 1) % cap] >= need) size--;
            qv[(head + size) % cap] = need; qt[(head + size) % cap] = t; size++;
            if (qt[head] < t - L) { head = (head + 1) % cap; size--; }
            double m = qv[head];
            sum += m - avg[p]; avg[p] = m; p = (p + 1) % (L + 1);
            g = Math.min(sum / (L + 1), g + release * (1 - g));
            if (t >= L) {
                int i = (int) (t - L);
                y[i] = (short) Math.round(Math.max(-ceiling, Math.min(ceiling, x[i] * gain * g)));
            }
        }
    }
}
