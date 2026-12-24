package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 0.25: the opening card, as on the desktop (ai-film-lab-v2 film/ffilm/cover.py, the film.yaml shot s00:
 * `src: analysis/title.jpg, duration: 2.0, move: static`). His picture, picked from the gallery or taken like a
 * section's photo, is the film's first 2.0 s: the whole 9:16 picture (cover.fill: filled, never letterboxed, cut to
 * 9:16 around its centre), no move, no 2.5D, no captions; the music, when there is some, already plays under it.
 * 0.26: the film's title written on it as the desktop's card does (cover.compose with pos "bottom"): the biggest type
 * that fits, white with a shadow, centred, its block 7 % above the bottom, over a dark gradient (Title, layout, scrim).
 * The picture is films/<film>/cover/photo.jpg (Photos.file with the key "cover", kept by the same code as a photo).
 * No Android imports: tested on the PC (PhotoT).
 */
final class Cover {
    private Cover() {}

    /** The folder key of the cover picture. film.js never gives it to a section. */
    static final String KEY = "cover";
    /** The desktop's opening card: duration 2.0 (scaffold.py, every film.yaml's s00). */
    static final double SECONDS = 2.0;
    static final long SAMPLES = Math.round(SECONDS * Cut.FS);
    /** The window at scale 1, centred, no roll: the whole 9:16 picture (Moves.corners keeps it inside the photo). */
    static final double[] WINDOW = { 0.5, 0.5, 1.0, 0 };
    static final String SILENCE = "silence.wav";

    static File file(File root, String filmId) { return Photos.file(root, filmId, KEY); }

    static boolean is(Cut.Part p) { return p != null && KEY.equals(p.kind); }

    // ---- 0.26: the title, with the desktop's numbers (film/ffilm/cover.py) ----
    static final double TITLE_MAX_WIDTH = 0.86, TITLE_LINE_SPACING = 1.04, TITLE_START = 0.17, TITLE_MARGIN = 0.07,
        TITLE_MAX_BLOCK = 0.30, SCRIM_STRENGTH = 0.78, SCRIM_FADE = 0.9;
    static final int TITLE_MAX_LINES = 3, TITLE_MIN_SIZE = 14;

    /** How wide a line is and how tall a line of type is, at a size in pixels (Android's Paint on the phone). */
    interface Measure { float width(String s, float size); float lineHeight(float size); }

    /** Where the title goes: its size, lines, line height, step between lines, the block's top, and the gradient's top. */
    static final class Title {
        int size, lh, step, y0, blockH, scrimTop; List<String> lines;
        @Override public String toString() { return size + "px " + lines + " y0=" + y0 + " h=" + blockH; }
    }

    /** Greedy word wrap at maxPx (fonts.wrap_to_width); a newline he typed is kept. */
    static List<String> wrap(String text, float size, double maxPx, Measure m) {
        List<String> lines = new ArrayList<>();
        for (String para : text.split("\r?\n")) {
            String[] w = para.trim().split("\\s+");
            if (w.length == 0 || w[0].isEmpty()) continue;
            String cur = w[0];
            for (int i = 1; i < w.length; i++) {
                String trial = cur + " " + w[i];
                if (m.width(trial, size) <= maxPx) cur = trial; else { lines.add(cur); cur = w[i]; }
            }
            lines.add(cur);
        }
        if (lines.isEmpty()) lines.add(text);
        return lines;
    }

    /**
     * The title on a w x h card (cover.layout_title and compose, pos "bottom"): sized down from 17 % of the height by
     * 6 % steps until it is at most three lines, every line inside 86 % of the width and the block at most 30 % of the
     * height. Null when the title is blank (the picture alone, as the desktop's compose).
     */
    static Title layout(String text, int w, int h, Measure m) {
        if (text == null || text.trim().isEmpty()) return null;
        double maxPx = w * TITLE_MAX_WIDTH, maxBlock = h * TITLE_MAX_BLOCK;
        Title t = new Title();
        int size = Math.max(TITLE_MIN_SIZE, (int) (h * TITLE_START));
        List<String> lines = null;
        while (size > TITLE_MIN_SIZE) {
            lines = wrap(text, size, maxPx, m);
            int lh = Math.round(m.lineHeight(size));
            int block = (int) (lh * TITLE_LINE_SPACING) * (lines.size() - 1) + lh;
            boolean inside = true;
            for (String ln : lines) if (m.width(ln, size) > maxPx) inside = false;
            if (lines.size() <= TITLE_MAX_LINES && block <= maxBlock && inside) break;
            size = (int) (size * 0.94);
            lines = null;
        }
        if (lines == null) { size = TITLE_MIN_SIZE; lines = wrap(text, size, maxPx, m); }
        t.size = size; t.lines = lines;
        t.lh = Math.round(m.lineHeight(size));
        t.step = (int) (t.lh * TITLE_LINE_SPACING);
        t.blockH = t.step * (lines.size() - 1) + t.lh;
        t.y0 = h - (int) (h * TITLE_MARGIN) - t.blockH;
        t.scrimTop = t.y0 - (int) (t.lh * 0.3);
        return t;
    }

    /** How much each row of the card is darkened (cover.scrim): 0.78 from `top` down, fading in as a square over 0.9 of the block above it. */
    static float[] scrim(int h, int top, int bottom) {
        float[] mask = new float[h];
        int block = Math.max(1, bottom - top), fade = (int) (block * SCRIM_FADE);
        for (int y = Math.max(0, top); y < h; y++) mask[y] = (float) SCRIM_STRENGTH;
        int start = Math.max(0, top - fade), n = top - start;
        for (int i = 0; i < n; i++) {
            double x = n > 1 ? i / (double) (n - 1) : 0;
            mask[start + i] = (float) (x * x * SCRIM_STRENGTH);
        }
        return mask;
    }

    /** The opening card's part with no title. */
    static Cut.Part part(File root, String filmId) throws IOException { return part(root, filmId, ""); }

    /** The opening card's part (2.0 s of silence beside the picture, written once) carrying the film's title, or null when the film has no cover picture. */
    static Cut.Part part(File root, String filmId, String title) throws IOException {
        File f = file(root, filmId);
        if (f == null || !f.isFile() || f.length() == 0) return null;
        File wav = new File(f.getParentFile(), SILENCE);
        if (Cut.wavSamples(wav) != SAMPLES) {
            File tmp = new File(f.getParentFile(), SILENCE + ".part");
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                o.write(Wav.header(Cut.FS, SAMPLES));
                o.write(new byte[(int) (SAMPLES * 2)]);
            }
            if (wav.exists() && !wav.delete()) throw new IOException("cannot replace the cover's silence");
            if (!tmp.renameTo(wav)) throw new IOException("cannot keep the cover's silence");
        }
        Cut.Part p = new Cut.Part();
        p.kind = KEY; p.key = KEY; p.label = "Cover"; p.text = ""; p.take = "";
        p.wav = wav; p.samples = SAMPLES; p.frames = Cut.frames(SAMPLES);
        p.photo = f; p.move = "static";
        p.title = title == null || title.trim().equals("Untitled film") ? "" : title.trim();   // 0.58: a film he has not named shows the picture alone
        return p;
    }
}
