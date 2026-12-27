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

    /** 0.36: how much silence is kept before his first word and after his last (s), as KEEP/2 inside; a sound under RUN s is not speech (reasoned: the tap on Start take is a click). */
    static final double END_KEEP = 0.2, RUN = 0.15;
    /** 0.38, his choice "cut it": a sound shorter than OPENER s followed by GAP s or more of silence is not his first word (reasoned numbers, not measured on his takes). */
    static final double OPENER = 0.5, GAP = 1.0;

    /**
     * 0.36, his ask ("cut silence wherever there is speech"): where the take's speech starts and ends, END_KEEP s kept
     * either side, as {start, end} in seconds; the same line as quiet() (0.35 between room and voice), a run of RUN s
     * or more above it is speech. Null when room and voice are under 12 dB apart or no run is long enough (nothing trimmed).
     */
    static double[] ends(double[] lv, double seconds) {
        if (lv.length == 0) return null;
        double floor = percentile(lv, 10), voice = percentile(lv, 90);
        if (voice - floor < NEEDS_RANGE_DB) return null;
        double line = floor + (voice - floor) * QUIET_FRACTION;
        int need = (int) Math.round(RUN / WINDOW), start = -1;
        List<int[]> runs = new ArrayList<>();
        for (int i = 0; i <= lv.length; i++) {
            boolean b = i < lv.length && lv[i] >= line;
            if (b && start < 0) start = i;
            else if (!b && start >= 0) { if (i - start >= need) runs.add(new int[] { start, i }); start = -1; }
        }
        if (runs.isEmpty()) return null;
        // 0.38 (his phone: a grunt, then 2-3 s of silence, kept): a sound under OPENER s with GAP s or more of silence
        // after it, before more sound, is no first word; cut with the silence. The last sound in the take is always kept.
        int o = (int) Math.round(OPENER / WINDOW), g = (int) Math.round(GAP / WINDOW), k = 0;
        while (k < runs.size() - 1 && runs.get(k)[1] - runs.get(k)[0] < o && runs.get(k + 1)[0] - runs.get(k)[1] >= g) k++;
        int first = runs.get(k)[0], last = runs.get(runs.size() - 1)[1];
        return new double[] { Math.max(0, first * WINDOW - END_KEEP), Math.min(seconds, last * WINDOW + END_KEEP) };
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
     * Every section with a take (not the opening card) loses its silence before the first word and after the last
     * (0.36, ends); a voice section (no camera picture) also has its long pauses inside shortened. A section that
     * changed gets its shorter copy tight-takeN.wav and points at it (its slide and captions follow, being placed on
     * that WAV); a camera section's picture starts at p.head. Returns one line per section that changed.
     */
    static List<String> apply(List<Cut.Part> parts) throws IOException {
        List<String> said = new ArrayList<>();
        java.util.Locale R = java.util.Locale.ROOT;
        for (Cut.Part p : parts) {
            if (Cover.KEY.equals(p.kind) || p.take == null || p.take.isEmpty()) continue;
            short[] x = read(p.wav);
            double secs = x.length / (double) Cut.FS;
            double[] lv = levels(p.heard == null ? x : read(p.heard), Cut.FS), e = ends(lv, secs); // 0.70: the pauses of the take as recorded
            double a = e == null ? 0 : e[0], b = e == null ? secs : e[1];
            List<double[]> c = new ArrayList<>();
            if (a > 1e-9) c.add(new double[] { 0, a });
            int inside = 0;
            if (p.mp4 == null) for (double[] k : cuts(quiet(lv, OVER), secs)) if (k[0] >= a && k[1] <= b) { c.add(k); inside++; }
            boolean tail = b < secs - 1e-9;
            if (tail) c.add(new double[] { b, secs });
            if (c.isEmpty()) continue;
            short[] y = splice(x, Cut.FS, c);
            File t = new File(p.wav.getParentFile(), "tight-" + p.take + ".wav");
            write(t, y, Cut.FS);
            StringBuilder s = new StringBuilder(p.label + ":");
            if (a > 1e-9) s.append(String.format(R, " start %.1f s", a));
            if (tail) s.append(String.format(R, " end %.1f s", secs - b));
            if (inside > 0) s.append(" ").append(inside).append(" pause(s) shortened");
            s.append(String.format(R, ", %.1f s", (x.length - y.length) / (double) Cut.FS));
            said.add(s.toString());
            p.wav = t; p.samples = y.length; p.frames = Cut.frames(p.samples); p.cuts = c;
            if (p.mp4 != null) p.head = a;
        }
        return said;
    }
}
