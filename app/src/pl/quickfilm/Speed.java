package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 0.27: his takes play faster in the film, as on the desktop (ai-film-lab-v2 film/ffilm/record.py REC_SPEED = 1.25,
 * on every recorded take and voiceover: "talking to a lens, people are slower than they think"; 1.2 until he asked for
 * 1.25 on 2026-10-05). The take on disk stays at his speed; the faster copy is fast-<take>.wav beside it and the part
 * points at it, so the captions, the slides, the music and the sound follow it. A camera section's picture is read
 * 1.25 times as fast (sourceUs), so the face stays on the words. The opening card is not sped up.
 * The voice keeps its pitch: WSOLA (a time stretch by overlapped, aligned windows; the desktop uses ffmpeg's atempo,
 * the same family). No Android imports: tested on the PC (MixT).
 */
final class Speed {
    private Speed() {}

    /** The desktop's record.REC_SPEED. */
    static final double SPEED = 1.25;
    /** Window 40 ms, hops of half a window out, the best alignment looked for within 10 ms either side (reasoned: a voice's pitch period is 2.5 to 12 ms). */
    static final double WINDOW = 0.040, SEEK = 0.010;

    /** Where in the take (µs from its start) frame i of a section played at speed shows. */
    static long sourceUs(long i, double speed) { return Math.round(Cut.frameUs(i) * speed); }

    /** x played `speed` times as fast at the same pitch: round(n / speed) samples. */
    static short[] stretch(short[] x, int fs, double speed) {
        int n = x.length, outN = (int) Math.round(n / speed);
        if (n == 0 || outN == 0) return new short[0];
        int N = Math.max(4, (int) Math.round(fs * WINDOW)) & ~1, hs = N / 2, seek = (int) Math.round(fs * SEEK);
        if (n < N + 2 * seek) return resample(x, outN); // shorter than a window: nothing to align
        double[] w = new double[N];
        for (int i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); // periodic Hann: halves overlap to 1
        double[] y = new double[outN + N], norm = new double[outN + N];
        int prev = 0; // where the last window was taken from
        for (int k = 0; (long) k * hs < outN; k++) {
            int at = k * hs, nominal = (int) Math.round(at * speed), from;
            if (k == 0) from = 0;
            else {
                int natural = prev + hs; // the take's own continuation of the last window
                from = best(x, natural, nominal, seek, N);
            }
            from = Math.max(0, Math.min(n - N, from));
            for (int i = 0; i < N && at + i < y.length; i++) { y[at + i] += w[i] * x[from + i]; norm[at + i] += w[i]; }
            prev = from;
        }
        short[] out = new short[outN];
        for (int i = 0; i < outN; i++) {
            double v = norm[i] > 1e-12 ? y[i] / norm[i] : 0; // y is a sum of w * x and norm of w: an exact average even where one window barely reaches
            out[i] = (short) Math.max(-32768, Math.min(32767, Math.round(v)));
        }
        return out;
    }

    /** The start near `nominal` whose window looks most like the one starting at `natural` (cross-correlation): every 2nd start on every 4th sample, then the starts beside the best on every 2nd. */
    private static int best(short[] x, int natural, int nominal, int seek, int N) {
        int n = x.length;
        if (natural < 0 || natural + N > n) return nominal;
        int lo = Math.max(0, nominal - seek), hi = Math.min(n - N, nominal + seek), best = Math.max(0, Math.min(n - N, nominal));
        double top = -Double.MAX_VALUE;
        for (int d = lo; d <= hi; d += 2) { double c = like(x, d, natural, N, 4); if (c > top) { top = c; best = d; } }
        int c0 = best; top = -Double.MAX_VALUE;
        for (int d = Math.max(lo, c0 - 1); d <= Math.min(hi, c0 + 1); d++) { double c = like(x, d, natural, N, 2); if (c > top) { top = c; best = d; } }
        return best;
    }

    private static double like(short[] x, int d, int natural, int N, int step) {
        double c = 0, e = 1e-9;
        for (int i = 0; i < N; i += step) { double a = x[d + i]; c += a * x[natural + i]; e += a * a; }
        return c / Math.sqrt(e);
    }

    /** A very short sound, linearly read to the new length (no window fits). */
    private static short[] resample(short[] x, int outN) {
        short[] o = new short[outN];
        for (int i = 0; i < outN; i++) {
            double s = outN > 1 ? i * (x.length - 1) / (double) (outN - 1) : 0;
            int a = (int) s, b = Math.min(x.length - 1, a + 1);
            o[i] = (short) Math.round(x[a] + (x[b] - x[a]) * (s - a));
        }
        return o;
    }

    /** Every section but the opening card gets its faster copy; the part then points at it. One line per section. */
    static List<String> apply(List<Cut.Part> parts, double speed) throws IOException {
        List<String> said = new ArrayList<>();
        if (speed == 1.0) return said;
        for (Cut.Part p : parts) {
            if (Cover.is(p)) continue;
            short[] x = Tighten.read(p.wav);
            short[] y = stretch(x, Cut.FS, speed);
            File f = new File(p.wav.getParentFile(), "fast-" + p.wav.getName());
            Tighten.write(f, y, Cut.FS);
            said.add(p.label + ": " + String.format(java.util.Locale.ROOT, "%.1f s -> %.1f s", x.length / (double) Cut.FS, y.length / (double) Cut.FS));
            p.wav = f; p.samples = y.length; p.frames = Cut.frames(p.samples); p.speed = speed;
        }
        return said;
    }
}
