package pl.quickfilm;

import java.util.HashMap;
import java.util.Map;
import java.util.Random;

/**
 * 0.21: the camera on a photo, as the desktop moves it (ai-film-lab-v2 film/ffilm/moves.py: windows_for, window_at,
 * choose_moves; render.py: window_affine, is_too_tall). Same names, same taste numbers, amount 1, the focus from
 * Focus (0.31; the middle before),
 * sine in-out easing. A window is {cx, cy, scale, roll}: its centre as a fraction of the photo, its tightness (1 = the
 * largest 9:16 window that fits the photo) and its tilt in degrees. No Android imports: tested on the PC (PhotoT).
 */
final class Moves {
    private Moves() {}

    static final double PUSH = 0.16, PAN = 0.13, DRIFT = 0.045, ROLL = 0.5, SETTLE = 0.85, BASE = 1.06, TALL_BY = 0.9;
    static final double ASPECT = 9.0 / 16.0;

    /** What he can pick on the Write screen; "auto" lets choose() pick. */
    static final String[] CHOICES = { "auto", "push_in", "pull_out", "pan_left", "pan_right", "tilt_up", "tilt_down", "drift_left", "drift_right", "rise", "static" };

    static final Map<String, String> FAMILY = new HashMap<>();
    static {
        FAMILY.put("push_in", "in"); FAMILY.put("pull_out", "out");
        FAMILY.put("pan_left", "lateral"); FAMILY.put("pan_right", "lateral"); FAMILY.put("drift_left", "lateral"); FAMILY.put("drift_right", "lateral");
        FAMILY.put("tilt_up", "vertical"); FAMILY.put("tilt_down", "vertical"); FAMILY.put("rise", "vertical");
        FAMILY.put("static", "static");
    }

    /** The desktop's pool for automatic moves (push_in and drift_right twice, as there). */
    private static final String[] POOL = { "push_in", "pull_out", "pan_left", "pan_right", "drift_left", "drift_right", "tilt_up", "push_in", "drift_right" };

    /** A known move, else "auto". */
    static String clean(String m) {
        if (m != null) for (String c : CHOICES) if (c.equals(m)) return m;
        return "auto";
    }

    /** True for a photo narrower than the 9:16 frame by more than TALL_BY: no crop shows it whole, so auto gives it a rise. */
    static boolean tall(int w, int h) { return h > 0 && (w / (double) h) < ASPECT * TALL_BY; }

    /**
     * One move per section: asked[i] is null for a section without a photo (it gets null), his move (kept), or "auto".
     * Auto: rise on a tall photo, else from the pool, never of the family of the photo before it. Same seed, same moves.
     */
    static String[] choose(String[] asked, boolean[] tallPhoto, long seed) {
        Random rng = new Random(seed);
        String[] out = new String[asked.length];
        String lastFamily = null;
        for (int i = 0; i < asked.length; i++) {
            if (asked[i] == null) continue;
            String m = clean(asked[i]);
            if (m.equals("auto")) {
                if (tallPhoto != null && i < tallPhoto.length && tallPhoto[i]) m = "rise";
                else {
                    java.util.List<String> options = new java.util.ArrayList<>();
                    for (String p : POOL) if (!FAMILY.get(p).equals(lastFamily)) options.add(p);
                    m = options.isEmpty() ? POOL[rng.nextInt(POOL.length)] : options.get(rng.nextInt(options.size()));
                }
            }
            out[i] = m;
            lastFamily = FAMILY.get(m);
        }
        return out;
    }

    /** The desktop's sine in-out ease. */
    static double ease(double t) { t = Math.max(0, Math.min(1, t)); return 0.5 * (1 - Math.cos(Math.PI * t)); }

    /** The camera at time t (0..1) of the section: {cx, cy, scale, roll}, the focus in the middle. */
    static double[] window(String move, double t, String seed) { return window(move, t, seed, 0.5, 0.5); }

    /**
     * The camera at time t (0..1) of the section: {cx, cy, scale, roll}. The jitter is seeded by `seed` (the section's
     * key). 0.31: (fx, fy) is the photo's focus (Focus); as the desktop's still, the move starts 0.35 of the way from the
     * middle to it and a push ends 0.85 of the way (windows_for: lead_mid, lead_near). A rise ignores it.
     */
    static double[] window(String move, double t, String seed, double fx, double fy) {
        double mx = 0.5 + (fx - 0.5) * 0.35, my = 0.5 + (fy - 0.5) * 0.35, nx = 0.5 + (fx - 0.5) * 0.85, ny = 0.5 + (fy - 0.5) * 0.85;
        Random rng = new Random(seed == null ? 0 : seed.hashCode());
        double jx = (rng.nextDouble() * 2 - 1) * 0.012, jy = (rng.nextDouble() * 2 - 1) * 0.012;
        double rd = rng.nextBoolean() ? 1 : -1;
        double[] f, to;
        String m = clean(move);
        switch (m) {
            case "auto": case "push_in":
                f = new double[] { mx, my, BASE, 0 }; to = new double[] { nx + jx, ny + jy, BASE + PUSH, ROLL * rd * 0.4 }; break;
            case "pull_out":
                f = new double[] { nx, ny, BASE + PUSH, ROLL * rd * 0.4 }; to = new double[] { mx + jx, my + jy, BASE, 0 }; break;
            case "pan_left": case "pan_right": {
                double d = m.equals("pan_left") ? -1 : 1, s = BASE + 0.06;
                f = new double[] { mx - d * PAN * 0.5, my, s, -ROLL * 0.5 * d }; to = new double[] { mx + d * PAN * 0.5, my + jy, s, ROLL * 0.5 * d }; break;
            }
            case "tilt_up": case "tilt_down": {
                double d = m.equals("tilt_up") ? -1 : 1, s = BASE + 0.06;
                f = new double[] { mx, my - d * PAN * 0.45, s, 0 }; to = new double[] { mx + jx, my + d * PAN * 0.45, s, 0 }; break;
            }
            case "drift_left": case "drift_right": {
                double d = m.equals("drift_left") ? -1 : 1, s = BASE + 0.03;
                f = new double[] { mx - d * DRIFT, my, s, 0 }; to = new double[] { mx + d * DRIFT, my, s + 0.012, ROLL * 0.3 * d }; break;
            }
            case "rise": // bottom to top over the whole photo, no zoom; reaches the top at SETTLE
                f = new double[] { 0.5, 1.0, 1.0, 0 }; to = new double[] { 0.5, 1.0 - 1.0 / SETTLE, 1.0, 0 }; break;
            default: // static
                f = new double[] { mx, my, BASE, 0 }; to = f.clone();
        }
        double e = ease(t) * SETTLE;
        double[] w = new double[4];
        for (int k = 0; k < 4; k++) w[k] = f[k] + (to[k] - f[k]) * e;
        return w;
    }

    /**
     * 0.30: `columns`, the desktop's move for a 2160x1920 board of two columns (moves.py COLUMNS_*, _columns_at): hold
     * on the left column, pan to the right one, hold there. COLUMNS_HOLD of the section on each column (by the clock),
     * or, with a cross word, a COLUMNS_PAN-second pan centred on it. The holds sit COLUMNS_BREATH tighter than a whole
     * column; mid-pan the camera opens out to exactly one column (scale 1).
     */
    static final double COLUMNS_HOLD = 0.375, COLUMNS_BREATH = 0.04, COLUMNS_PAN = 2.0;

    /**
     * The camera on a board at `sec` seconds of a section `dur` seconds long: {cx, cy, scale, roll}. `cross` is when his
     * words pass from A to B (seconds from the section's start), NaN for none: then the clock. Not on the desktop: the
     * cross is kept COLUMNS_PAN from either end, so each column is held whole for at least a second; a section shorter
     * than two pans goes by the clock.
     */
    static double[] columns(double sec, double dur, double cross) {
        double u;
        if (Double.isNaN(cross) || dur < 2 * COLUMNS_PAN) {
            double t = dur > 0 ? sec / dur : 0;
            u = (t - COLUMNS_HOLD) / Math.max(1.0 - 2 * COLUMNS_HOLD, 1e-6);
        } else {
            double c = Math.max(COLUMNS_PAN, Math.min(dur - COLUMNS_PAN, cross));
            u = (sec - (c - COLUMNS_PAN / 2)) / COLUMNS_PAN;
        }
        u = Math.max(0, Math.min(1, u));
        double s = 1.0 + COLUMNS_BREATH, e = ease(u);
        double[] w = { 0.25 + 0.5 * e, 0.5, s, 0 };
        if (u > 0 && u < 1) w[2] += (1.0 - w[2]) * Math.sin(Math.PI * u);
        return w;
    }

    /**
     * Where the frame's four corners read the photo (W x H), as fractions (x right, y down), in the order of Maker's
     * quad: bottom-left, bottom-right, top-left, top-right of the frame. The window is kept inside the photo, roll
     * included (render.window_affine).
     */
    static float[] corners(int W, int H, double[] win) {
        double w0 = Math.min(W, H * ASPECT), h0 = w0 / ASPECT;
        double sc = Math.max(win[2], 0.01), w = w0 / sc, h = h0 / sc;
        double th = Math.toRadians(win[3]), cos = Math.cos(th), sin = Math.sin(th);
        double ex = Math.abs(w / 2 * cos) + Math.abs(h / 2 * sin), ey = Math.abs(w / 2 * sin) + Math.abs(h / 2 * cos);
        double cx = Math.max(ex, Math.min(win[0] * W, Math.max(ex, W - ex)));
        double cy = Math.max(ey, Math.min(win[1] * H, Math.max(ey, H - ey)));
        double[][] d = { { -w / 2, h / 2 }, { w / 2, h / 2 }, { -w / 2, -h / 2 }, { w / 2, -h / 2 } };
        float[] out = new float[8];
        for (int i = 0; i < 4; i++) {
            out[2 * i] = (float) ((cx + d[i][0] * cos - d[i][1] * sin) / W);
            out[2 * i + 1] = (float) ((cy + d[i][0] * sin + d[i][1] * cos) / H);
        }
        return out;
    }
}
