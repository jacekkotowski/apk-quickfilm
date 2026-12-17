package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * A voice section's slide (0.14): the page draws it (js/core/slides.js) as one PNG per step and saves them through the
 * bridge as films/<film>/<key>/slide/stepN.png plus slide.json {kind, steps, texts}. Maker shows step 0 from the
 * section's start and each next step with a 0.4 s crossfade where its share of his speech begins: the speech found in
 * the take (Captions.speech) shared by the letters of the steps' texts (Captions.share), as the captions are.
 * No Android imports: tested on the PC (tests/T.java).
 */
final class Slides {
    private Slides() {}

    static final int MAX_STEPS = 12;
    static final double FADE = Captions.FADE;

    /** The slide folder of a section's folder. */
    static File dir(File sectionDir) { return new File(sectionDir, "slide"); }

    /** "films/<film>/<key>/slide/stepN.png" or ".../slide/slide.json" as a file under root, or null for any other name. */
    static File file(File root, String name) {
        if (name == null) return null;
        String[] p = name.split("/", -1);
        if (p.length != 5 || !p[0].equals("films") || !p[3].equals("slide")) return null;
        if (!(p[4].equals("slide.json") || stepOf(p[4]) >= 0)) return null;
        File d = Takes.dir(root, p[1], p[2]);
        return d == null ? null : new File(dir(d), p[4]);
    }

    /** N of "stepN.png" (0 to MAX_STEPS - 1), else -1. */
    static int stepOf(String f) {
        if (f == null || !f.startsWith("step") || !f.endsWith(".png")) return -1;
        String n = f.substring(4, f.length() - 4);
        if (n.isEmpty() || n.length() > 2) return -1;
        for (int i = 0; i < n.length(); i++) if (n.charAt(i) < '0' || n.charAt(i) > '9') return -1;
        int k = Integer.parseInt(n);
        return k < MAX_STEPS && String.valueOf(k).equals(n) ? k : -1;
    }

    /**
     * Writes a slide file (bridge savePng / saveResult). Returns the path or "error:...".
     * slide.json is written last by the page: it removes the older steps past its count. An empty slide.json
     * removes the whole slide (the section is a text card again).
     */
    static String save(File root, String name, byte[] data) {
        File f = file(root, name);
        if (f == null) return "error:not a slide file";
        File d = f.getParentFile();
        try {
            if (f.getName().equals("slide.json")) {
                if (data == null || data.length == 0) { removeAll(d); return "removed"; }
                Info in = parse(new String(data, StandardCharsets.UTF_8));
                if (in == null) return "error:slide.json is not {kind, steps, texts}";
                File[] old = d.listFiles();
                if (old != null) for (File o : old) { int k = stepOf(o.getName()); if (k >= in.steps) o.delete(); }
            }
            if (!d.isDirectory() && !d.mkdirs()) return "error:cannot make " + d.getName();
            File part = new File(d, f.getName() + ".part");
            try (FileOutputStream o = new FileOutputStream(part)) { o.write(data == null ? new byte[0] : data); }
            if (f.exists() && !f.delete()) return "error:cannot replace " + f.getName();
            if (!part.renameTo(f)) return "error:cannot write " + f.getName();
            return f.getPath();
        } catch (IOException e) { return "error:" + e.getMessage(); }
    }

    private static void removeAll(File d) {
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) f.delete();
        d.delete();
    }

    /**
     * What slide.json says. 0.30: a code slide is a board (columns true): one 2160x1920 picture, code A in the left
     * column and B in the right, the camera panned from A to B (Moves.columns); parts = his words about A and about B
     * (split by the page at the cross word or the empty line), or none.
     */
    static final class Info {
        String kind; int steps; boolean columns; final List<String> texts = new ArrayList<>(), parts = new ArrayList<>(); final List<File> pngs = new ArrayList<>();
        @Override public String toString() { return kind + " " + steps + " steps " + texts; }
    }

    static Info parse(String json) {
        try {
            Map<String, Object> m = Json.obj(Json.parse(json));
            List<Object> t = m == null ? null : Json.list(m.get("texts"));
            if (t == null) return null;
            Info in = new Info();
            in.kind = Json.str(m, "kind"); in.steps = (int) Json.num(m, "steps");
            for (Object o : t) in.texts.add(Json.str(o));
            if (in.steps < 1 || in.steps > MAX_STEPS || in.texts.size() != in.steps) return null;
            in.columns = Boolean.TRUE.equals(m.get("columns"));
            List<Object> pa = Json.list(m.get("parts"));
            if (in.columns && pa != null) for (Object o : pa) in.parts.add(Json.str(o));
            if (in.columns && (in.steps != 1 || (in.parts.size() != 0 && in.parts.size() != 2))) return null;
            return in;
        } catch (RuntimeException e) { return null; }
    }

    /** The slide of a section's folder, or null when it has none or a step's picture is missing (then: the text card). */
    static Info read(File sectionDir) {
        File d = dir(sectionDir), j = new File(d, "slide.json");
        if (!j.isFile()) return null;
        Info in;
        try { in = parse(new String(Files.readAllBytes(j.toPath()), StandardCharsets.UTF_8)); } catch (IOException e) { return null; }
        if (in == null) return null;
        for (int k = 0; k < in.steps; k++) {
            File p = new File(d, "step" + k + ".png");
            if (!p.isFile() || p.length() == 0) return null;
            in.pngs.add(p);
        }
        return in;
    }

    /** Frames of a crossfade (0.4 s at 24 fps). */
    static double fadeFrames() { return FADE * Cut.FPS; }

    /**
     * The frame (from the section's start) where each step appears. Step 0 at 0. Step k at the start of its share of
     * the speech, 0.1 s early (as a caption), and at least one crossfade after the step before it while the section
     * lasts. speech null = none found: the shares are of the whole section.
     */
    static int[] starts(List<String> texts, boolean[] speech, int frames) { return starts(texts, speech, frames, null, null); }

    /**
     * 0.29: step k (k > 0) starts on the first of its words found in his timed words (Words.find, after the step
     * before it), 0.1 s early. A step not found, or every step when there are no word times, gets its letters share as
     * before; each step not found is added to `missing` (with its text) when words were timed.
     */
    static int[] starts(List<String> texts, boolean[] speech, int frames, Words.Timed t, List<String> missing) {
        int n = texts.size();
        int[] s = new int[n];
        if (n == 0 || frames <= 0) return s;
        double[][] sh = Captions.share(texts, speech, frames);
        double[] at = sh[0].clone();
        if (t != null) {
            int from = 0;
            for (int k = 1; k < n; k++) {
                if (texts.get(k).trim().isEmpty()) continue;
                int i = Words.find(t.words, texts.get(k), from);
                if (i < 0) { if (missing != null) missing.add("step " + (k + 1) + " (\"" + texts.get(k).trim() + "\")"); continue; }
                at[k] = t.s[i]; from = i + 1;
            }
        }
        int fade = (int) Math.ceil(fadeFrames());
        for (int k = 1; k < n; k++) {
            int f = (int) Math.round(Math.max(0, at[k] - Captions.LEAD) * Cut.FPS);
            f = Math.max(f, s[k - 1] + fade);
            s[k] = Math.min(f, frames - 1);
        }
        return s;
    }

    /**
     * 0.30: when a board's pan is centred (seconds from the section's start): on the first of B's words found in his
     * timed words (Words.find, from where A's words end), else where B's share of the letters of his speech begins
     * (Captions.share, as the steps before 0.29). NaN when the page found no parts: the camera pans by the clock.
     * B's words not found among timed words are added to `missing`.
     */
    static double crossAt(Info in, boolean[] speech, int frames, Words.Timed t, List<String> missing) {
        if (in == null || !in.columns || in.parts.size() != 2 || in.parts.get(1).trim().isEmpty()) return Double.NaN;
        if (t != null) {
            int i = Words.find(t.words, in.parts.get(1), Words.split(in.parts.get(0)).size());
            if (i < 0) i = Words.find(t.words, in.parts.get(1), 0);
            if (i >= 0) return t.s[i];
            if (missing != null) missing.add("B (\"" + in.parts.get(1).trim() + "\")");
        }
        return Captions.share(in.parts, speech, frames)[0][1];
    }

    /** The step shown on frame i (the last one that has started). */
    static int stepAt(int[] starts, int i) {
        int k = 0;
        while (k + 1 < starts.length && starts[k + 1] <= i) k++;
        return k;
    }

    /** How far step k (shown on frame i) has faded in over the step before it: 0 to 1; step 0 is always 1. */
    static float alpha(int[] starts, int k, int i) {
        if (k == 0) return 1;
        return (float) Math.max(0, Math.min(1, (i - starts[k] + 1) / fadeFrames()));
    }
}
