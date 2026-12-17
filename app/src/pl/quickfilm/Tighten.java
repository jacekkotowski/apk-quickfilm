package pl.quickfilm;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Long pauses inside a voice section are shortened, as the desktop does (ai-film-lab-v2 film/ffilm/tighten.py and
 * ingest.py, same numbers): the take's loudness in 50 ms windows (RMS, dBFS), a line between its room (10th percentile)
 * and its voice (90th) at 0.35 of the way, a pause of 0.6 s or more under that line wholly inside the take keeps 0.2 s
 * either side and loses its middle, with a 5 ms fade at each join. Under 12 dB between room and voice nothing is cut.
 * Camera sections are left alone (a cut there is a jump in the face), as on the desktop. The take is never changed:
 * the shorter copy is tight-takeN.wav next to it. No Android imports: tested on the PC (MixT).
 */
final class Tighten {
    private Tighten() {}

    static final double WINDOW = 0.05, OVER = 0.6, KEEP = 0.4, FADE = 0.005, QUIET_FRACTION = 0.35, NEEDS_RANGE_DB = 12.0;

    /** dBFS of each 50 ms window. */
    static double[] levels(short[] x, int fs) {
        int n = Math.max(1, (int) Math.round(fs * WINDOW)), m = x.length / n;
        double[] out = new double[m];
        for (int w = 0; w < m; w++) {
            double s = 0;
            for (int i = w * n; i < (w + 1) * n; i++) s += (double) x[i] * x[i];
            out[w] = 20 * Math.log10(Math.max(Math.sqrt(s / n), 1e-9) / 32768.0);
        }
        return out;
    }

    static double percentile(double[] v, double p) {
        double[] s = v.clone(); java.util.Arrays.sort(s);
        if (s.length == 0) return 0;
        double r = p / 100.0 * (s.length - 1); int lo = (int) Math.floor(r), hi = Math.min(s.length - 1, lo + 1);
        return s[lo] + (s[hi] - s[lo]) * (r - lo);
    }

    /** The pauses (start, end in seconds) of over seconds or more; empty when room and voice are under 12 dB apart. */
    static List<double[]> quiet(double[] lv, double over) {
        List<double[]> q = new ArrayList<>();
        if (lv.length == 0) return q;
        double floor = percentile(lv, 10), voice = percentile(lv, 90);
        if (voice - floor < NEEDS_RANGE_DB) return q;
        double line = floor + (voice - floor) * QUIET_FRACTION;
        int start = -1;
        for (int i = 0; i <= lv.length; i++) {
            boolean b = i < lv.length && lv[i] < line;
            if (b && start < 0) start = i;
            else if (!b && start >= 0) { if ((i - start) * WINDOW >= over - 1e-6) q.add(new double[] { start * WINDOW, i * WINDOW }); start = -1; }
        }
        return q;
    }

    /** What to remove: the middle of each pause wholly inside the take (not touching its start or end), keep/2 left either side. */
    static List<double[]> cuts(List<double[]> quiet, double seconds) {
        List<double[]> out = new ArrayList<>();
        for (double[] p : quiet) {
            if (p[0] <= 1e-9 || p[1] >= seconds - WINDOW - 1e-9) continue;
            if (p[1] - p[0] < OVER - 1e-6) continue;
            out.add(new double[] { p[0] + KEEP / 2, p[1] - KEEP / 2 });
        }
        return out;
    }

    /** The recording without the cuts, with a 5 ms fade either side of each join. */
    static short[] splice(short[] x, int fs, List<double[]> cuts) {
        List<int[]> keep = new ArrayList<>();
        int at = 0;
        for (double[] c : cuts) { int a = (int) Math.round(c[0] * fs), b = (int) Math.round(c[1] * fs); keep.add(new int[] { at, a }); at = b; }
        keep.add(new int[] { at, x.length });
        int total = 0; for (int[] k : keep) total += Math.max(0, k[1] - k[0]);
        short[] y = new short[total];
        int n = Math.max(1, (int) (FADE * fs)), o = 0;
        for (int j = 0; j < keep.size(); j++) {
            int a = keep.get(j)[0], b = keep.get(j)[1], len = Math.max(0, b - a);
            for (int i = 0; i < len; i++) {
                double g = 1;
                if (j > 0 && len > n && i < n) g = i / (double) (n - 1);
                if (j < keep.size() - 1 && len > n && i >= len - n) g = Math.min(g, (len - 1 - i) / (double) (n - 1));
                y[o + i] = (short) Math.round(x[a + i] * g);
            }
            o += len;
        }
        return y;
    }

    /** A 16-bit mono WAV's samples (after its 44-byte header, as Wav.java writes it). */
    static short[] read(File f) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream((int) Math.max(0, f.length()));
        try (InputStream in = new FileInputStream(f)) { byte[] buf = new byte[1 << 16]; int k; while ((k = in.read(buf)) > 0) b.write(buf, 0, k); }
        byte[] d = b.toByteArray();
        int n = Math.max(0, (d.length - 44) / 2);
        short[] x = new short[n];
        for (int i = 0; i < n; i++) x[i] = (short) ((d[44 + 2 * i] & 0xff) | (d[45 + 2 * i] << 8));
        return x;
    }

    static void write(File f, short[] x, int fs) throws IOException {
        try (Wav w = new Wav(f, fs)) { w.write(x, 0, x.length); }
    }

    /**
     * Every voice section (no camera picture) gets its shorter copy when it has a pause to shorten; the part then points
     * at it (its slide and captions follow, being placed on that WAV). Returns one line per section that changed.
     */
    static List<String> apply(List<Cut.Part> parts) throws IOException {
        List<String> said = new ArrayList<>();
        for (Cut.Part p : parts) {
            if (p.mp4 != null) continue;
            short[] x = read(p.wav);
            List<double[]> c = cuts(quiet(levels(x, Cut.FS), OVER), x.length / (double) Cut.FS);
            if (c.isEmpty()) continue;
            short[] y = splice(x, Cut.FS, c);
            File t = new File(p.wav.getParentFile(), "tight-" + p.take + ".wav");
            write(t, y, Cut.FS);
            said.add(p.label + ": " + c.size() + " pause(s) shortened, " + String.format(java.util.Locale.ROOT, "%.1f", (x.length - y.length) / (double) Cut.FS) + " s");
            p.wav = t; p.samples = y.length; p.frames = Cut.frames(p.samples); p.cuts = c;
        }
        return said;
    }
}
