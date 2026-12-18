package pl.quickfilm;

import java.util.Arrays;

/**
 * 0.31: where a photo's subject is, as the desktop finds it (ai-film-lab-v2 film/ffilm/ingest.py find_focus): faces
 * first, else "detail energy". The desktop finds faces with OpenCV's Haar cascade and takes the largest face box's
 * centre, a third of the way down; the phone uses android.media.FaceDetector (in Android since API 1, no library),
 * which gives the midpoint between the eyes and their distance: the largest face is the one with the eyes farthest
 * apart, its focus that midpoint (about the same point as the desktop's). Maker runs the detector; this class picks.
 * Detail energy, step for step as the desktop on a picture at most 900 wide: |Laplacian| (OpenCV ksize 3), Gaussian
 * blur (sigma = the long side / 28), the top 12 % (numpy percentile 88), their centroid pulled 20 % towards the middle.
 * Measured against the desktop on four synthetic pictures (tests/PhotoT.java). No Android imports.
 */
final class Focus {
    private Focus() {}

    /** The desktop works on a picture at most this wide (cv2.resize in find_focus). */
    static final int WIDTH = 900;

    /** A focus point as fractions of the picture (x right, y down) and how it was found: face, detail or centre. */
    static final class Result {
        final double x, y; final String how;
        Result(double x, double y, String how) { this.x = x; this.y = y; this.how = how; }
        @Override public String toString() { return String.format(java.util.Locale.ROOT, "%.3f,%.3f %s", x, y, how); }
    }

    /** The largest face's eye midpoint, or null when no face was found. mx, my in pixels of a w x h picture. */
    static Result fromFaces(float[] mx, float[] my, float[] eyes, int w, int h) {
        int best = -1;
        for (int i = 0; i < eyes.length; i++) if (eyes[i] > 0 && (best < 0 || eyes[i] > eyes[best])) best = i;
        if (best < 0 || w <= 0 || h <= 0) return null;
        return new Result(clamp01(mx[best] / (double) w), clamp01(my[best] / (double) h), "face");
    }

    /** OpenCV's BGR2GRAY on ARGB pixels: (4899 R + 9617 G + 1868 B + 8192) >> 14. */
    static int[] grey(int[] argb) {
        int[] g = new int[argb.length];
        for (int i = 0; i < argb.length; i++) {
            int c = argb[i];
            g[i] = (((c >> 16) & 0xff) * 4899 + ((c >> 8) & 0xff) * 9617 + (c & 0xff) * 1868 + 8192) >> 14;
        }
        return g;
    }

    /** OpenCV's BORDER_REFLECT_101: ... 2 1 | 0 1 2 ... n-1 | n-2 ... */
    static int reflect(int i, int n) {
        if (n == 1) return 0;
        while (i < 0 || i >= n) i = i < 0 ? -i : 2 * n - 2 - i;
        return i;
    }

    /** The desktop's detail energy on a grey picture (0..255, row by row, w x h). */
    static Result detail(int[] g, int w, int h) {
        // |Laplacian|, ksize 3: [[2,0,2],[0,-8,0],[2,0,2]]
        float[] lap = new float[w * h];
        for (int y = 0; y < h; y++) {
            int ym = reflect(y - 1, h) * w, yp = reflect(y + 1, h) * w, y0 = y * w;
            for (int x = 0; x < w; x++) {
                int xm = reflect(x - 1, w), xp = reflect(x + 1, w);
                lap[y0 + x] = Math.abs(2 * (g[ym + xm] + g[ym + xp] + g[yp + xm] + g[yp + xp]) - 8 * g[y0 + x]);
            }
        }
        // Gaussian blur, sigma = long side / 28, OpenCV's kernel size for a float picture: round(sigma * 8 + 1) | 1
        double sigma = Math.max(w, h) / 28.0;
        int n = ((int) Math.round(sigma * 8 + 1)) | 1, r = n / 2;
        double[] k = new double[n]; double sum = 0;
        for (int i = 0; i < n; i++) { double d = i - r; k[i] = Math.exp(-d * d / (2 * sigma * sigma)); sum += k[i]; }
        for (int i = 0; i < n; i++) k[i] /= sum;
        float[] tmp = new float[w * h], blur = new float[w * h];
        int[] ix = new int[w + 2 * r];
        for (int i = 0; i < ix.length; i++) ix[i] = reflect(i - r, w);
        for (int y = 0; y < h; y++) {
            int y0 = y * w;
            for (int x = 0; x < w; x++) { double a = 0; for (int i = 0; i < n; i++) a += k[i] * lap[y0 + ix[x + i]]; tmp[y0 + x] = (float) a; }
        }
        int[] iy = new int[h + 2 * r];
        for (int i = 0; i < iy.length; i++) iy[i] = reflect(i - r, h) * w;
        double[] col = new double[w];
        for (int y = 0; y < h; y++) {
            Arrays.fill(col, 0);
            for (int i = 0; i < n; i++) { int row = iy[y + i]; double ki = k[i]; for (int x = 0; x < w; x++) col[x] += ki * tmp[row + x]; }
            for (int x = 0; x < w; x++) blur[y * w + x] = (float) col[x];
        }
        // the top 12 %: numpy's percentile 88 (linear between the two nearest)
        float[] sorted = blur.clone();
        Arrays.sort(sorted);
        double rank = 0.88 * (sorted.length - 1);
        int lo = (int) Math.floor(rank); int hi = Math.min(sorted.length - 1, lo + 1);
        double thresh = sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo);
        double m = 0, sx = 0, sy = 0;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (blur[y * w + x] >= thresh) { m++; sx += x; sy += y; }
        if (m < 10) return new Result(0.5, 0.5, "centre");
        double cx = sx / m / w, cy = sy / m / h;
        return new Result(0.5 + (cx - 0.5) * 0.8, 0.5 + (cy - 0.5) * 0.8, "detail");
    }

    private static double clamp01(double v) { return Math.max(0, Math.min(1, v)); }
}
