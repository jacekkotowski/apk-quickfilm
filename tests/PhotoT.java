package pl.quickfilm;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/** PC tests for 0.21: photo moves (Moves, the desktop's film/ffilm/moves.py) and a section's photo file (Photos).
 *  Each test's name is a sentence that must be true. */
public class PhotoT {
    static int pass = 0, fail = 0;
    static void ok(String sentence, boolean cond, Object detail) {
        if (cond) pass++; else { fail++; System.out.println("FAIL " + sentence + " -> " + detail); }
    }
    static boolean near(double a, double b) { return Math.abs(a - b) < 1e-9; }

    public static void main(String[] a) throws Exception {
        // ---- the desktop's numbers ----
        ok("the taste numbers are the desktop's: PUSH 0.16, PAN 0.13, DRIFT 0.045, ROLL 0.5, SETTLE 0.85, BASE 1.06, TALL_BY 0.9",
            near(Moves.PUSH, 0.16) && near(Moves.PAN, 0.13) && near(Moves.DRIFT, 0.045) && near(Moves.ROLL, 0.5)
            && near(Moves.SETTLE, 0.85) && near(Moves.BASE, 1.06) && near(Moves.TALL_BY, 0.9), "");
        ok("the moves he can pick are auto and the desktop's push, pull, pan, tilt, drift, rise and static",
            String.join(",", Moves.CHOICES).equals("auto,push_in,pull_out,pan_left,pan_right,tilt_up,tilt_down,drift_left,drift_right,rise,static"),
            String.join(",", Moves.CHOICES));
        ok("an unknown move is read as auto", Moves.clean("zoom_wild").equals("auto") && Moves.clean(null).equals("auto") && Moves.clean("pan_left").equals("pan_left"), "");

        // ---- where the camera is ----
        double[] w0 = Moves.window("push_in", 0, "k1"), w1 = Moves.window("push_in", 1, "k1");
        ok("a push in starts at BASE in the middle and ends SETTLE of the way to BASE + PUSH",
            near(w0[0], 0.5) && near(w0[1], 0.5) && near(w0[2], 1.06) && near(w1[2], 1.06 + 0.16 * 0.85), java.util.Arrays.toString(w1));
        double[] p0 = Moves.window("pull_out", 0, "k1"), p1 = Moves.window("pull_out", 1, "k1");
        ok("a pull out goes the other way: from BASE + PUSH towards BASE", near(p0[2], 1.22) && near(p1[2], 1.22 - 0.16 * 0.85), p0[2] + " " + p1[2]);
        double[] l0 = Moves.window("pan_left", 0, "k1"), l1 = Moves.window("pan_left", 1, "k1");
        double[] r0 = Moves.window("pan_right", 0, "k1"), r1 = Moves.window("pan_right", 1, "k1");
        ok("a pan right travels right by SETTLE of PAN and a pan left travels left",
            near(r1[0] - r0[0], 0.13 * 0.85) && near(l1[0] - l0[0], -0.13 * 0.85), (r1[0] - r0[0]) + " " + (l1[0] - l0[0]));
        double[] u0 = Moves.window("tilt_up", 0, "k1"), u1 = Moves.window("tilt_up", 1, "k1");
        ok("a tilt up travels up (the window's centre rises in the picture)", u1[1] < u0[1], u0[1] + " -> " + u1[1]);
        double[] s0 = Moves.window("static", 0, "k1"), s1 = Moves.window("static", 1, "k1");
        ok("static does not move and sits at BASE", near(s0[0], s1[0]) && near(s0[1], s1[1]) && near(s0[2], 1.06) && near(s1[2], 1.06), "");
        double[] e0 = Moves.window("rise", 0, "k1"), e1 = Moves.window("rise", 1, "k1");
        ok("a rise starts at the bottom at scale 1 and reaches the top at SETTLE", near(e0[1], 1.0) && near(e1[1], 0.0) && near(e0[2], 1.0), e1[1]);
        double[] m = Moves.window("push_in", 0.5, "k1");
        ok("the move is eased: half way in time is half way along what is shown (sine in-out)", near(m[2], 1.06 + 0.16 * 0.85 * 0.5), m[2]);
        double[] q = Moves.window("push_in", 0.25, "k1");
        ok("the start of the move is slow (a quarter of the time covers less than a quarter of the way)", q[2] - 1.06 < 0.25 * 0.16 * 0.85, q[2]);
        ok("the same section gets the same small jitter every time", java.util.Arrays.equals(Moves.window("push_in", 1, "k1"), Moves.window("push_in", 1, "k1")), "");
        double[] j = Moves.window("push_in", 1, "k2");
        ok("the jitter stays within 0.012 of the middle and the roll within 0.2 degrees", Math.abs(j[0] - 0.5) <= 0.012 && Math.abs(j[1] - 0.5) <= 0.012 && Math.abs(j[3]) <= 0.2 + 1e-9, java.util.Arrays.toString(j));

        // ---- the crop: a 9:16 window that stays inside the photo ----
        float[] c = Moves.corners(4000, 3000, new double[] { 0.5, 0.5, 1.0, 0 });
        // A landscape 4000x3000: the widest 9:16 window is 1687.5 wide and the full 3000 high, in the middle.
        ok("at scale 1 a landscape photo shows its full height, cut to 9:16 in the middle",
            near(c[4], (2000 - 843.75) / 4000.0) && near(c[5], 0) && near(c[0], (2000 - 843.75) / 4000.0) && near(c[1], 1), java.util.Arrays.toString(c));
        float[] t = Moves.corners(1080, 1920, new double[] { 0.5, 0.5, 1.0, 0 });
        ok("at scale 1 a 9:16 photo is shown whole", near(t[0], 0) && near(t[1], 1) && near(t[6], 1) && near(t[7], 0), java.util.Arrays.toString(t));
        float[] edge = Moves.corners(4000, 3000, new double[] { 0.0, 0.5, 1.06, 0 });
        ok("a window aimed past the left edge is kept inside the photo (no black edge)", edge[0] >= -1e-6 && edge[4] >= -1e-6, java.util.Arrays.toString(edge));
        float[] rise = Moves.corners(1000, 4000, Moves.window("rise", 1, "k"));
        ok("a rise on a tall photo ends with the top of the photo at the top of the frame", near(rise[5], 0), java.util.Arrays.toString(rise));
        float[] rl = Moves.corners(4000, 3000, new double[] { 0.5, 0.5, 1.2, 0.5 });
        boolean inside = true; for (float v : rl) inside &= v >= -1e-6 && v <= 1 + 1e-6;
        ok("a rolled window stays inside the photo", inside, java.util.Arrays.toString(rl));
        ok("a rolled window's top edge is not level", Math.abs(rl[5] - rl[7]) > 1e-4, rl[5] + " " + rl[7]);
        float[] z = Moves.corners(4000, 3000, new double[] { 0.5, 0.5, 2.0, 0 });
        ok("scale 2 shows half the width and half the height of scale 1", near(z[2] - z[0], (c[2] - c[0]) / 2) && near(z[1] - z[5], 0.5), java.util.Arrays.toString(z));

        // ---- choosing the moves ----
        ok("a photo narrower than 9:16 by more than TALL_BY is tall", Moves.tall(1000, 2200) && !Moves.tall(1080, 1920) && !Moves.tall(3000, 4000), "");
        String[] got = Moves.choose(new String[] { "auto", "auto", null, "auto", "auto", "auto", "auto", "auto", "auto" }, new boolean[9], 7);
        boolean noRepeat = true; String last = null;
        for (String g : got) { if (g == null) continue; if (last != null && Moves.FAMILY.get(g).equals(Moves.FAMILY.get(last))) noRepeat = false; last = g; }
        ok("automatic moves never put two of one family back to back", noRepeat, String.join(",", String.valueOf(java.util.Arrays.asList(got))));
        ok("a section without a photo gets no move", got[2] == null, got[2]);
        ok("the same film gets the same moves every time", java.util.Arrays.equals(got, Moves.choose(new String[] { "auto", "auto", null, "auto", "auto", "auto", "auto", "auto", "auto" }, new boolean[9], 7)), "");
        boolean fromPool = true; for (String g : got) if (g != null) fromPool &= java.util.Arrays.asList("push_in", "pull_out", "pan_left", "pan_right", "drift_left", "drift_right", "tilt_up").contains(g);
        ok("automatic moves come from the desktop's pool", fromPool, java.util.Arrays.toString(got));
        String[] his = Moves.choose(new String[] { "pan_left", "auto", "static" }, new boolean[3], 7);
        ok("his own move is kept as he picked it", his[0].equals("pan_left") && his[2].equals("static"), java.util.Arrays.toString(his));
        ok("the automatic move after his pan is not lateral", !Moves.FAMILY.get(his[1]).equals("lateral"), his[1]);
        String[] tl = Moves.choose(new String[] { "auto", "push_in" }, new boolean[] { true, true }, 7);
        ok("a tall photo on auto rises, and his own move on a tall photo is kept", tl[0].equals("rise") && tl[1].equals("push_in"), java.util.Arrays.toString(tl));

        // ---- the photo file ----
        int[] f1 = Photos.fit(4000, 3000);
        ok("a big landscape photo is kept with its 9:16 window 1350 px wide (1.25 x the frame)", Math.abs(Math.min(f1[0], f1[1] * 9.0 / 16) - 1350) <= 1, f1[0] + "x" + f1[1]);
        int[] f2 = Photos.fit(800, 600);
        ok("a small photo is not made bigger", f2[0] == 800 && f2[1] == 600, f2[0] + "x" + f2[1]);
        int[] f3 = Photos.fit(1500, 12000);
        ok("no side is kept longer than 4096 px", Math.max(f3[0], f3[1]) <= 4096, f3[0] + "x" + f3[1]);
        ok("the photo is decoded at the largest halving that is still at least the kept size",
            Photos.sampleSize(4000, 3000, 2400, 1800) == 1 && Photos.sampleSize(8000, 6000, 2400, 1800) == 2 && Photos.sampleSize(16000, 12000, 2400, 1800) == 4, "");
        File root = Files.createTempDirectory("qfphoto").toFile();
        File pf = Photos.file(root, "film1", "s1a");
        ok("a section's photo is films/<film>/<key>/photo.jpg", pf != null && pf.getPath().endsWith("films/film1/s1a/photo.jpg".replace('/', File.separatorChar)), pf);
        ok("a bad film id or key has no photo file", Photos.file(root, "../x", "s1") == null && Photos.file(root, "film1", "../s") == null, "");
        ok("the page may read a section's photo at takes/<film>/<key>/photo.jpg", pf.equals(Takes.resolve(root, "film1/s1a/photo.jpg")), Takes.resolve(root, "film1/s1a/photo.jpg"));
        ok("the page may not read other files in a section's folder", Takes.resolve(root, "film1/s1a/photo.json") == null && Takes.resolve(root, "film1/s1a/x.jpg") == null, "");

        // ---- the cut: which sections show a photo ----
        pf.getParentFile().mkdirs();
        Files.write(pf.toPath(), new byte[] { 1, 2, 3 });
        List<Cut.Part> parts = new ArrayList<>();
        for (String k : new String[] { "intro", "s1a", "s2b" }) { Cut.Part p = new Cut.Part(); p.key = k; parts.add(p); }
        int n = Photos.attach(parts, root, "film1", new String[] { "", "auto", "pan_left" });
        ok("a section asking for a photo gets it when the file is there, and one without the file stays without",
            n == 1 && parts.get(0).photo == null && pf.equals(parts.get(1).photo) && "auto".equals(parts.get(1).move) && parts.get(2).photo == null, n);

        // ---- 0.23: 2.5D, the desktop's parallax (film/ffilm/render.py parallax_maps, moves.py PARALLAX) ----
        ok("2.5D uses the desktop's numbers: PARALLAX 1, travel counted up to 0.1 of the window's width, strength 0.5 (film init's depth)",
            near(Parallax.PARALLAX, 1.0) && near(Parallax.TRAVEL, 0.1) && near(Parallax.STRENGTH, 0.5), "");
        float[] mid = Parallax.frame(1350, 2400, "pan_right", 0.5, "k1");
        ok("halfway through the move the camera has no travel and no zoom, so no point moves against another",
            Math.abs(mid[0]) < 1e-6 && Math.abs(mid[1]) < 1e-6 && Math.abs(mid[4]) < 1e-6, java.util.Arrays.toString(mid));
        float[] pr0 = Parallax.frame(2400, 1350, "pan_right", 0, "k1"), pr1 = Parallax.frame(2400, 1350, "pan_right", 1, "k1");
        ok("a pan right has travelled left of the middle at its start and right of it at its end", pr0[0] < 0 && pr1[0] > 0, pr0[0] + " " + pr1[0]);
        float[] st = Parallax.frame(1350, 2400, "static", 1, "k1");
        ok("a static photo has no travel and no zoom", Math.abs(st[0]) < 1e-6 && Math.abs(st[1]) < 1e-6 && Math.abs(st[4]) < 1e-6, java.util.Arrays.toString(st));
        float[] ri = Parallax.frame(1350, 6000, "rise", 1, "k1");
        double win = Math.min(1350, 6000 * Moves.ASPECT);   // the window's width in the photo at scale 1
        ok("a rise travels the whole photo but only 0.1 of the window's width counts",
            Math.abs(Math.abs(ri[1]) * 6000 - 0.1 * win) < 0.5, (Math.abs(ri[1]) * 6000) + " px of " + (0.1 * win));
        float[] pu = Parallax.frame(1350, 2400, "push_in", 1, "k1");
        ok("at the end of a push in the camera is closer than at mid-move (zoom above 0)", pu[4] > 0, pu[4]);
        double k = Parallax.PARALLAX * Parallax.STRENGTH;
        double[] at = Parallax.source(0.6, 0.4, 0.5, pr1, k, 0.5);
        ok("a point as near as the subject is read where the flat camera reads it", near(at[0], 0.6) && near(at[1], 0.4), at[0] + " " + at[1]);
        double[] nearP = Parallax.source(0.6, 0.4, 0.9, pr1, k, 0.5), farP = Parallax.source(0.6, 0.4, 0.1, pr1, k, 0.5);
        ok("a nearer point is read further along the camera's travel and a farther one against it",
            nearP[0] > 0.6 && farP[0] < 0.6, nearP[0] + " " + farP[0]);
        double[] grow = Parallax.source(pu[2] + 0.2, pu[3], 0.9, pu, k, 0.5);
        ok("on a push in a near point right of the centre is read nearer the centre, so near things grow more",
            grow[0] < pu[2] + 0.2, grow[0] + " vs " + (pu[2] + 0.2));
        int[] map = new int[100 * 100];
        java.util.Arrays.fill(map, 40);
        for (int y = 48; y <= 52; y++) for (int x = 48; x <= 52; x++) map[y * 100 + x] = 200;
        map[50 * 100 + 50] = 0;
        ok("the subject's depth is the median of a small patch in the middle of the map, so one stray pixel cannot pick it",
            near(Parallax.atFocus(map, 100, 100), 200 / 255.0), Parallax.atFocus(map, 100, 100));
        File df = Parallax.file(root, "film1", "s1a");
        ok("a section's depth map is films/<film>/<key>/depth.png, beside its photo", df != null && df.getParentFile().equals(pf.getParentFile()) && df.getName().equals("depth.png"), df);
        ok("no depth map is not current", !Parallax.current(pf, df), "");
        Files.write(df.toPath(), new byte[] { 9 });
        df.setLastModified(pf.lastModified() - 60000);
        ok("a depth map older than its photo is not current (the photo was replaced)", !Parallax.current(pf, df), "");
        df.setLastModified(pf.lastModified() + 1000);
        ok("a depth map made after its photo is current", Parallax.current(pf, df), "");
        ok("the page saves a depth map as PNG bytes and gets its path back", Parallax.save(root, "film1", "s1a", new byte[] { 1, 2 }).equals(df.getPath()) && df.length() == 2, df.length());
        ok("the page cannot save a depth map outside a section's folder", Parallax.save(root, "../x", "s1a", new byte[] { 1 }).startsWith("error:"), "");

        // ---- 0.25: the opening card (the desktop's s00: his picture, 2.0 s, static) ----
        File cf = Cover.file(root, "film1");
        ok("the cover picture is films/<film>/cover/photo.jpg, kept and served like a section's photo",
            cf != null && cf.getPath().endsWith("films/film1/cover/photo.jpg".replace('/', File.separatorChar)) && cf.equals(Takes.resolve(root, "film1/cover/photo.jpg")), cf);
        ok("a film without a cover picture has no opening card", Cover.part(root, "film1") == null, "");
        cf.getParentFile().mkdirs();
        Files.write(cf.toPath(), new byte[] { 1, 2, 3 });
        Cut.Part cp = Cover.part(root, "film1");
        ok("the opening card lasts the desktop's 2.0 s: 48 frames over 96000 samples of silence",
            cp != null && cp.frames == 48 && cp.samples == 96000 && Cut.wavSamples(cp.wav) == 96000 && Cover.is(cp) && cf.equals(cp.photo), cp == null ? null : cp.frames + " " + cp.samples);
        byte[] sil = Files.readAllBytes(cp.wav.toPath());
        boolean quiet = true; for (int i = 44; i < sil.length; i++) if (sil[i] != 0) quiet = false;
        ok("the opening card is silent (the music, when there is some, plays under it)", quiet && sil.length == 44 + 96000 * 2, sil.length);
        ok("the opening card shows the whole 9:16 picture, no zoom, no roll",
            java.util.Arrays.equals(Moves.corners(1080, 1920, Cover.WINDOW), new float[] { 0, 1, 1, 1, 0, 0, 1, 0 }), java.util.Arrays.toString(Moves.corners(1080, 1920, Cover.WINDOW)));
        float[] wide = Moves.corners(1920, 1080, Cover.WINDOW);
        ok("a wide picture is cut to 9:16 around its centre, never squeezed (the desktop's cover.fill)",
            Math.abs(wide[0] - (1920 - 607.5) / 2 / 1920) < 1e-4 && Math.abs(wide[2] - (1920 + 607.5) / 2 / 1920) < 1e-4 && wide[1] == 1 && wide[5] == 0, java.util.Arrays.toString(wide));
        ok("a vertical 1080x1920 graphic is kept at its own size, pixel for pixel", java.util.Arrays.equals(Photos.fit(1080, 1920), new int[] { 1080, 1920 }), java.util.Arrays.toString(Photos.fit(1080, 1920)));
        List<Cut.Part> withCard = new ArrayList<>(); withCard.add(cp);
        ok("shortening pauses leaves the opening card's silence alone", Tighten.apply(withCard).isEmpty() && cp.samples == 96000 && cp.wav.getName().equals("silence.wav"), cp.samples);

        // ---- 0.26: the title on the opening card (the desktop's cover.compose, pos "bottom") ----
        ok("the title numbers are the desktop's: 86 % wide, lines 1.04 apart, at most 3 lines, from 17 % of the height, 7 % margin, block at most 30 %, gradient 0.78 fading over 0.9",
            near(Cover.TITLE_MAX_WIDTH, 0.86) && near(Cover.TITLE_LINE_SPACING, 1.04) && Cover.TITLE_MAX_LINES == 3 && near(Cover.TITLE_START, 0.17)
            && near(Cover.TITLE_MARGIN, 0.07) && near(Cover.TITLE_MAX_BLOCK, 0.30) && near(Cover.SCRIM_STRENGTH, 0.78) && near(Cover.SCRIM_FADE, 0.9), "");
        Cover.Measure fake = new Cover.Measure() {   // every letter 0.55 of the size wide, a line 1.2 of the size tall
            public float width(String s, float size) { return 0.55f * size * s.length(); }
            public float lineHeight(float size) { return 1.2f * size; }
        };
        Cut.Part ct = Cover.part(root, "film1", "  Kołobrzeg zimą ");
        ok("the opening card carries the film's title as he typed it (the desktop writes the film's name)", ct != null && ct.title.equals("Kołobrzeg zimą"), ct == null ? null : ct.title);
        ok("a blank title writes nothing on the card, the picture is shown alone", Cover.layout("   ", 1080, 1920, fake) == null && Cover.layout(null, 1080, 1920, fake) == null, "");
        Cover.Title t1 = Cover.layout("Ab", 1080, 1920, fake);
        ok("a short title is set at the desktop's first size, 17 % of the height, on one line", t1.size == 326 && t1.lines.size() == 1, t1);
        ok("the title's block ends 7 % of the height above the bottom", t1.y0 + t1.blockH == 1920 - 134, t1.y0 + t1.blockH);
        Cover.Title t3 = Cover.layout("Dlaczego test na dziewięćdziesiąt pięć procent dokładny myli się tak często", 1080, 1920, fake);
        boolean fits = true; for (String ln : t3.lines) if (fake.width(ln, t3.size) > 1080 * 0.86) fits = false;
        ok("a long title is made smaller until it is at most three lines, each inside 86 % of the width, the block at most 30 % of the height",
            t3.lines.size() <= 3 && fits && t3.blockH <= 1920 * 0.30 && t3.size < 326 && String.join(" ", t3.lines).equals("Dlaczego test na dziewięćdziesiąt pięć procent dokładny myli się tak często"), t3);
        ok("a line he broke himself stays broken", Cover.layout("Kołobrzeg\nzimą", 1080, 1920, fake).lines.size() == 2, Cover.layout("Kołobrzeg\nzimą", 1080, 1920, fake));
        float[] sm = Cover.scrim(1920, 1500, 1700);
        ok("the gradient darkens 0.78 from just above the type to the bottom, nothing high above it, and fades in as a square over 0.9 of the block",
            near(sm[1500], (float) 0.78) && near(sm[1919], (float) 0.78) && sm[1500 - 181] == 0 && sm[1500 - 180] == 0 && near(sm[1499], (float) 0.78)
            && Math.abs(sm[1410] - (float) (Math.pow(90 / 179.0, 2) * 0.78)) < 1e-6, sm[1410]);

        // ---- 0.30: columns, a code board of two columns panned from A to B (moves.py _columns_at) ----
        ok("the columns numbers are the desktop's: 0.375 of the section held on each column, 4 % tighter than a column, a 2.0 s pan",
            near(Moves.COLUMNS_HOLD, 0.375) && near(Moves.COLUMNS_BREATH, 0.04) && near(Moves.COLUMNS_PAN, 2.0), "");
        double N = Double.NaN;
        double[] h0 = Moves.columns(0, 20, N), h1 = Moves.columns(0.37 * 20, 20, N), h2 = Moves.columns(0.63 * 20, 20, N), h3 = Moves.columns(20, 20, N);
        ok("without a cross word the camera holds on the left column's middle until 0.375 of the section, 4 % tighter than the column",
            near(h0[0], 0.25) && near(h1[0], 0.25) && near(h0[1], 0.5) && near(h0[2], 1.04) && near(h1[2], 1.04) && near(h0[3], 0), java.util.Arrays.toString(h1));
        ok("without a cross word the camera holds on the right column from 0.625 of the section to its end", near(h2[0], 0.75) && near(h3[0], 0.75) && near(h3[2], 1.04), java.util.Arrays.toString(h2));
        double[] hm = Moves.columns(10, 20, N);
        ok("half way through the pan the camera is between the columns and opened out to exactly one column", near(hm[0], 0.5) && near(hm[2], 1.0), java.util.Arrays.toString(hm));
        double[] c0 = Moves.columns(5.99, 20, 7.0), c1 = Moves.columns(7.0, 20, 7.0), c2 = Moves.columns(8.01, 20, 7.0);
        ok("with a cross word the pan takes 2.0 s centred on it: left column until 1 s before, right column from 1 s after",
            near(c0[0], 0.25) && near(c1[0], 0.5) && near(c2[0], 0.75) && near(c1[2], 1.0), c0[0] + " " + c1[0] + " " + c2[0]);
        double[] q1 = Moves.columns(6.5, 20, 7.0);
        ok("the pan starts slowly (sine in-out, as on the desktop)", q1[0] > 0.25 && q1[0] < 0.25 + 0.25 * 0.5, q1[0]);
        double[] late = Moves.columns(9.0, 9.5, 9.2);
        ok("a cross word too near the section's end is moved so the right column is still reached, held from its last second", near(Moves.columns(8.5, 9.5, 9.2)[0], 0.75) && near(late[0], 0.75), Moves.columns(8.5, 9.5, 9.2)[0]);
        ok("a cross word too near the start is moved so the left column is held for the section's first second", near(Moves.columns(1.0, 9.5, 0.2)[0], 0.25) && near(Moves.columns(3.0, 9.5, 0.2)[0], 0.75), Moves.columns(1.0, 9.5, 0.2)[0]);
        ok("a section shorter than two pans (4 s) pans by the clock, cross word or not", near(Moves.columns(0.75, 1.5, 0.5)[0], 0.5) && near(Moves.columns(0, 1.5, 0.5)[0], 0.25), Moves.columns(0.75, 1.5, 0.5)[0]);
        float[] lc = Moves.corners(2160, 1920, h0), rc = Moves.corners(2160, 1920, h3);
        ok("on a 2160x1920 board the left hold shows only the left column, 4 % inside it, and the right hold only the right",
            lc[0] > 0 && lc[2] < 0.5 && Math.abs((lc[0] + lc[2]) / 2 - 0.25) < 1e-6 && Math.abs((lc[2] - lc[0]) - 0.5 / 1.04) < 1e-6 && rc[0] > 0.5 && rc[2] < 1, java.util.Arrays.toString(lc) + " " + java.util.Arrays.toString(rc));
        float[] mc = Moves.corners(2160, 1920, hm);
        ok("mid-pan the window is one whole column, top to bottom, never past the board's edge", Math.abs((mc[2] - mc[0]) - 0.5) < 1e-6 && Math.abs(mc[1] - 1) < 1e-6 && Math.abs(mc[5]) < 1e-6, java.util.Arrays.toString(mc));

        // ---- 0.31: the photo's focus (a face, else detail energy), the desktop's ingest.find_focus and windows_for ----
        double[] fo0 = Moves.window("push_in", 0, "k1", 0.8, 0.3), fo1 = Moves.window("push_in", 1, "k1", 0.8, 0.3);
        double jx1 = Moves.window("push_in", 1, "k1")[0] - 0.5 - 0 * 0, mx = 0.5 + 0.3 * 0.35, nx = 0.5 + 0.3 * 0.85;
        ok("a push in starts 0.35 of the way from the middle to the focus and moves towards 0.85 of the way, as the desktop's still",
            near(fo0[0], mx) && near(fo0[1], 0.5 - 0.2 * 0.35) && near(fo1[0], mx + (nx + jx1 / 0.85 - mx) * 0.85), fo0[0] + " " + fo0[1] + " " + fo1[0]);
        boolean same = true;
        for (String mv : Moves.CHOICES) for (double tt : new double[] { 0, 0.3, 1 }) same &= java.util.Arrays.equals(Moves.window(mv, tt, "k3", 0.5, 0.5), Moves.window(mv, tt, "k3"));
        ok("a focus in the middle gives exactly the moves of 0.21-0.30", same, "");
        ok("a rise ignores the focus: bottom to top over the whole photo", java.util.Arrays.equals(Moves.window("rise", 0.4, "k1", 0.9, 0.1), Moves.window("rise", 0.4, "k1")), "");
        double[] pl = Moves.window("pan_left", 0.5, "k1", 0.2, 0.5), pc = Moves.window("pan_left", 0.5, "k1");
        ok("a pan, a tilt, a drift and static are moved by 0.35 of the focus's distance from the middle",
            near(pl[0] - pc[0], -0.3 * 0.35) && near(Moves.window("static", 0, "k1", 0.5, 0.9)[1], 0.5 + 0.4 * 0.35)
            && near(Moves.window("drift_right", 0, "k1", 0.7, 0.5)[0] - Moves.window("drift_right", 0, "k1")[0], 0.2 * 0.35)
            && near(Moves.window("tilt_up", 0, "k1", 0.5, 0.2)[1] - Moves.window("tilt_up", 0, "k1")[1], -0.3 * 0.35), pl[0] + " " + pc[0]);

        Focus.Result ff = Focus.fromFaces(new float[] { 100, 400 }, new float[] { 300, 200 }, new float[] { 30, 60 }, 600, 800);
        ok("of several faces the largest (eyes farthest apart) is the focus, at the midpoint between its eyes", ff != null && near(ff.x, 400 / 600.0) && near(ff.y, 200 / 800.0) && ff.how.equals("face"), ff);
        ok("no face found gives no focus from faces", Focus.fromFaces(new float[0], new float[0], new float[0], 600, 800) == null, "");
        int[] argb = { 0xffff0000, 0xff00ff00, 0xff0000ff, 0xff808080 };
        int[] gr = Focus.grey(argb);
        ok("grey is OpenCV's BGR2GRAY: (4899 R + 9617 G + 1868 B + 8192) >> 14", gr[0] == 76 && gr[1] == 150 && gr[2] == 29 && gr[3] == 128, java.util.Arrays.toString(gr));
        // The desktop's find_focus (ingest.py, OpenCV 4.14) on the same synthetic pictures, measured 2026-12-17:
        // p1 0.298152 0.290350, p2 0.690605 0.655485, p3 0.499000 0.499000, p4 0.685540 0.661938 (all "detail").
        double[][] want = { { 0.298152, 0.290350 }, { 0.690605, 0.655485 }, { 0.499, 0.499 }, { 0.685540, 0.661938 } };
        int[][] pics = { pic1(), pic2(), pic3(), pic4() }; int[][] dims = { { 600, 800 }, { 900, 600 }, { 400, 400 }, { 500, 700 } };
        StringBuilder fgot = new StringBuilder(); boolean close = true;
        for (int pi = 0; pi < 4; pi++) {
            Focus.Result r = Focus.detail(pics[pi], dims[pi][0], dims[pi][1]);
            fgot.append(String.format(java.util.Locale.ROOT, "p%d %.6f %.6f %s; ", pi + 1, r.x, r.y, r.how));
            close &= Math.abs(r.x - want[pi][0]) < 0.002 && Math.abs(r.y - want[pi][1]) < 0.002 && r.how.equals("detail");
        }
        System.out.println("PhotoT: detail focus " + fgot);
        ok("the detail focus is the desktop's find_focus within 0.002 on four test pictures", close, fgot);
        ok("detail in the upper left of a picture puts its focus there, pulled 20 % back towards the middle", Focus.detail(pic1(), 600, 800).x < 0.35 && Focus.detail(pic1(), 600, 800).y < 0.35, "");
        int[] depthMap = new int[100 * 100];
        for (int y = 0; y < 100; y++) for (int x = 0; x < 100; x++) depthMap[y * 100 + x] = x < 50 ? 40 : 200;
        ok("the subject's depth is read at the focus, not at the middle (render.focus_depth)", near(Parallax.atFocus(depthMap, 100, 100, 0.2, 0.5), 40 / 255.0) && near(Parallax.atFocus(depthMap, 100, 100, 0.8, 0.5), 200 / 255.0), "");
        float[] pfo = Parallax.frame(1000, 1500, "push_in", 0.7, "k1", 0.8, 0.3), pno = Parallax.frame(1000, 1500, "push_in", 0.7, "k1");
        ok("the 2.5D camera follows the focus too", pfo[2] > pno[2] && pfo[3] < pno[3], pfo[2] + " " + pno[2]);

        // 0.69: the camera's picture (Look). The right-hand side is what the desktop's own code gives (render._glow's curve at 0.25 on
        // OpenCV's Lab, then _tone_lut(1.08, 0.03)); the desktop's sharpening left out.
        int[][] lIn = { { 0, 0, 0 }, { 60, 47, 40 }, { 120, 94, 79 }, { 200, 156, 132 }, { 240, 240, 240 } };
        int[][] lDesk = { { 24, 24, 24 }, { 87, 72, 63 }, { 128, 101, 84 }, { 207, 161, 136 }, { 249, 249, 249 } };
        double lWorst = 0; for (int i = 0; i < lIn.length; i++) { double[] o = Look.look(lIn[i][0], lIn[i][1], lIn[i][2]); for (int lk = 0; lk < 3; lk++) lWorst = Math.max(lWorst, Math.abs(o[lk] - lDesk[i][lk])); }
        ok("a face, dark or bright, comes out as on the desktop (within 4 levels of 255)", lWorst < 4, lWorst);
        boolean lUp = true; double lBefore = -1; for (int v = 0; v < 256; v++) { double o = Look.look(v, v, v)[0]; lUp &= o >= lBefore; lBefore = o; }
        ok("a brighter grey never comes out darker than a darker one", lUp, "");
        ok("the shader is written with the same numbers", Look.GLSL.contains("0.1050 * exp(-d * d * 19.5313)") && Look.GLSL.contains("* 1.0800 + 0.5) * 0.9700 + 0.0300"), Look.GLSL);

        System.out.println("PhotoT: " + pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }

    // ---- 0.31: synthetic pictures, built as /tmp focus_ref.py builds them for the desktop (grey 0-255, row by row) ----
    static int[] pic1() {
        int w = 600, h = 800; int[] g = new int[w * h]; java.util.Arrays.fill(g, 128);
        for (int y = 80; y < 300; y++) for (int x = 60; x < 240; x++) g[y * w + x] = ((x / 8) + (y / 8)) % 2 == 1 ? 255 : 0;
        return g;
    }
    static int[] pic2() {
        int w = 900, h = 600; int[] g = new int[w * h]; java.util.Arrays.fill(g, 90);
        for (int y = 350; y < 560; y++) for (int x = 600; x < 860; x++) g[y * w + x] = ((x / 10) + (y / 10)) % 2 == 1 ? 255 : 20;
        for (int y = 50; y < 120; y++) for (int x = 50; x < 150; x++) g[y * w + x] = (x / 3) % 2 == 1 ? 200 : 60;
        return g;
    }
    static int[] pic3() { int[] g = new int[400 * 400]; java.util.Arrays.fill(g, 77); return g; }
    static int[] pic4() {
        int w = 500, h = 700; int[] g = new int[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) g[y * w + x] = (int) (x * 0.2 + y * 0.1);
        for (int y = 455; y < 530; y++) for (int x = 333; x < 401; x++) g[y * w + x] = 240;
        return g;
    }
}
