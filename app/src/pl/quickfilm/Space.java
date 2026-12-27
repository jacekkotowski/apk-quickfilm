package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.util.List;

/**
 * 0.71, his "Do a bit of space": a small room around his voice, felt rather than heard. Not on the desktop, which left reverb
 * out (its gates cut the tail, and on a phone's speaker reverb can sound like a bathroom); so here it comes after the filter,
 * the gates, the cuts and the speed, before the music, and it is little: 20 dB under his voice, gone (60 dB down) in 0.35 s,
 * beginning 12 ms after it, without the low hum (under 250 Hz) and the splash of an s (over 5 kHz) that make a bathroom.
 * The numbers are chosen, not measured on his voice. The voice itself goes through unchanged; the room is added to it.
 * The room is eight delays that feed one another (a feedback delay network, Hadamard matrix), the usual cheap way.
 * No Android imports: tested on the PC (MixT).
 */
final class Space {
    private Space() {}

    static final double UNDER_DB = 20, LASTS_S = 0.35, AFTER_S = 0.004, LOW_HZ = 250, HIGH_HZ = 5000;
    // AFTER_S and the shortest delay together are the 12 ms.
    /** The delays in samples at 48 kHz, 8 to 29 ms, prime numbers, so their echoes do not fall together into a tone. */
    private static final int[] D = { 389, 487, 593, 701, 839, 1009, 1187, 1409 };

    /** All sections' voices in order with the room around them, written to out, as one part for the film's sound. */
    static Cut.Part around(List<Cut.Part> parts, File out) throws IOException {
        short[] x = Music.voices(parts);
        add(x, Cut.FS);
        Tighten.write(out, x, Cut.FS);
        Cut.Part p = new Cut.Part();
        p.label = "sound"; p.wav = out; p.samples = x.length; p.frames = Cut.frames(x.length);
        return p;
    }

    /** Adds the room to x, UNDER_DB below x's own level. The peaks stay far from the top: the voice chain ends at -5 dBFS. */
    static void add(short[] x, int fs) {
        float[] w = room(x, fs);
        double a = 0, b = 0;
        for (int i = 0; i < x.length; i++) { a += (double) x[i] * x[i]; b += (double) w[i] * w[i]; }
        if (a == 0 || b == 0) return;
        double g = Math.sqrt(a / b) * Math.pow(10, -UNDER_DB / 20);
        for (int i = 0; i < x.length; i++) x[i] = (short) Math.max(-32768, Math.min(32767, Math.round(x[i] + g * w[i])));
    }

    /** Only the room's answer to x, at no particular level. */
    static float[] room(short[] x, int fs) {
        int n = x.length, k = D.length, pre = (int) Math.round(AFTER_S * fs);
        float[][] line = new float[k][]; int[] at = new int[k]; double[] g = new double[k], o = new double[k];
        for (int j = 0; j < k; j++) {
            int d = (int) Math.round(D[j] * (fs / 48000.0));
            line[j] = new float[d]; g[j] = Math.pow(10, -3.0 * d / (LASTS_S * fs)) / Math.sqrt(k);
        }
        Biquad low = Biquad.highPass(fs, LOW_HZ), high = Biquad.lowPass(fs, HIGH_HZ);
        float[] out = new float[n];
        for (int i = 0; i < n; i++) {
            double in = i >= pre ? high.process(low.process(x[i - pre])) : 0, y = 0;
            for (int j = 0; j < k; j++) { o[j] = line[j][at[j]]; y += (j & 1) == 0 ? o[j] : -o[j]; }
            for (int s = 1; s < k; s <<= 1)                       // the Hadamard matrix: every delay feeds all of them
                for (int j = 0; j < k; j++) if ((j & s) == 0) { double p = o[j], q = o[j + s]; o[j] = p + q; o[j + s] = p - q; }
            for (int j = 0; j < k; j++) { line[j][at[j]] = (float) (in + o[j] * g[j]); if (++at[j] == line[j].length) at[j] = 0; }
            out[i] = (float) y;
        }
        return out;
    }
}
