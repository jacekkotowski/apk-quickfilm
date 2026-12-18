package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * 0.23: 2.5D on every photo, the desktop's parallax (film/ffilm/render.py parallax_maps, moves.py PARALLAX).
 * The page makes a depth map of each photo once (js/core/depth.js, Depth Anything V2 Small int8, 0 far .. 1 near) and
 * saves it as films/<film>/<key>/depth.png; Maker reads the photo through it. Every point is read moved by
 *   k x (the camera's travel from mid-move - (point - window centre) x zoom),  k = PARALLAX x STRENGTH x (depth - subject's depth)
 * so the subject stays where the flat camera puts it, nearer slides further with the camera, farther against it, and
 * on a push nearer grows a little more. No Android imports: tested on the PC (PhotoT).
 */
final class Parallax {
    private Parallax() {}

    /** moves.py PARALLAX: at strength 1 the nearest thing moves up to half the camera's travel more than the subject. */
    static final double PARALLAX = 1.0;
    /** moves.py PARALLAX_TRAVEL: the camera's travel counted, at most this fraction of the window's width (a rise would tear). */
    static final double TRAVEL = 0.1;
    /** film.yaml's `depth:` as `film init` writes it on the desktop (decision 0013). */
    static final double STRENGTH = 0.5;
    static final String NAME = "depth.png";

    static File file(File root, String filmId, String key) {
        File d = Takes.dir(root, filmId, key);
        return d == null ? null : new File(d, NAME);
    }

    /** True when the depth map is there and was made after the photo (a replaced photo needs a new map). */
    static boolean current(File photo, File depth) {
        return photo != null && depth != null && photo.isFile() && depth.isFile() && depth.length() > 0
            && depth.lastModified() >= photo.lastModified();
    }

    /** Writes the page's PNG as the section's depth map (through a .part file). Its path, or "error:...". */
    static String save(File root, String filmId, String key, byte[] png) {
        File f = file(root, filmId, key);
        if (f == null) return "error:bad section";
        if (png == null || png.length == 0) return "error:empty depth map";
        File d = f.getParentFile();
        if (!d.isDirectory() && !d.mkdirs()) return "error:cannot make " + d.getName();
        File part = new File(d, NAME + ".part");
        try (FileOutputStream o = new FileOutputStream(part)) { o.write(png); }
        catch (IOException e) { return "error:" + e.getMessage(); }
        if (f.exists() && !f.delete()) return "error:cannot replace " + NAME;
        if (!part.renameTo(f)) return "error:cannot write " + NAME;
        return f.getPath();
    }

    /** render.focus_depth with the focus in the middle. */
    static double atFocus(int[] grey, int w, int h) { return atFocus(grey, w, h, 0.5, 0.5); }

    /** render.focus_depth: the median of a patch 2% of the long side around the focus (0.31: Focus), as 0..1 (grey is 0..255, row by row). */
    static double atFocus(int[] grey, int w, int h, double fx, double fy) {
        int r = Math.max(1, (int) (0.02 * Math.max(w, h)));
        int x = Math.max(0, Math.min(w - 1, (int) (fx * w))), y = Math.max(0, Math.min(h - 1, (int) (fy * h)));
        int x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r), y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
        int[] v = new int[(x1 - x0 + 1) * (y1 - y0 + 1)];
        int n = 0;
        for (int yy = y0; yy <= y1; yy++) for (int xx = x0; xx <= x1; xx++) v[n++] = grey[yy * w + xx] & 0xff;
        java.util.Arrays.sort(v);
        double m = n % 2 == 1 ? v[n / 2] : (v[n / 2 - 1] + v[n / 2]) / 2.0;
        return m / 255.0;
    }

    /**
     * The camera at time t (0..1) of a photo W x H on `move`, for the shader, in the photo's 0..1 coordinates (x right,
     * y down): {travel x, travel y, window centre x, window centre y, zoom}. Travel is from mid-move (Moves.window at
     * t 0.5 = the desktop's window_mid, SETTLE x 0.5 of the way), each axis capped at TRAVEL x the window's width in pixels;
     * zoom = scale / mid-move scale - 1.
     */
    static float[] frame(int W, int H, String move, double t, String seed) { return frame(W, H, move, t, seed, 0.5, 0.5); }

    /** As frame(), the camera moving towards the photo's focus (0.31, Moves.window with fx, fy). */
    static float[] frame(int W, int H, String move, double t, String seed, double fx, double fy) {
        double[] win = Moves.window(move, t, seed, fx, fy), mid = Moves.window(move, 0.5, seed, fx, fy);
        float[] c = Moves.corners(W, H, win), m = Moves.corners(W, H, mid);
        double cx = (c[0] + c[2] + c[4] + c[6]) / 4, cy = (c[1] + c[3] + c[5] + c[7]) / 4;
        double mx = (m[0] + m[2] + m[4] + m[6]) / 4, my = (m[1] + m[3] + m[5] + m[7]) / 4;
        double w0 = Math.min(W, H * Moves.ASPECT), w = w0 / Math.max(win[2], 0.01), cap = TRAVEL * w;
        double tx = Math.max(-cap, Math.min(cap, (cx - mx) * W)), ty = Math.max(-cap, Math.min(cap, (cy - my) * H));
        double zoom = win[2] / Math.max(mid[2], 0.01) - 1.0;
        return new float[] { (float) (tx / W), (float) (ty / H), (float) cx, (float) cy, (float) zoom };
    }

    /**
     * Where a point (u, v) that the flat camera reads is read instead, at depth d: the shader's sum, written out for
     * the tests. k is PARALLAX x STRENGTH, focus the subject's depth.
     */
    static double[] source(double u, double v, double d, float[] fr, double k, double focus) {
        double s = k * (d - focus);
        return new double[] { u + s * (fr[0] - (u - fr[2]) * fr[4]), v + s * (fr[1] - (v - fr[3]) * fr[4]) };
    }
}
