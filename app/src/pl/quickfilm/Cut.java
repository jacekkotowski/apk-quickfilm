package pl.quickfilm;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * The film's cut (step 3): for every section in order, the chosen take's voice (takeN.wav, 48 kHz mono) and, when it
 * has one, its picture (takeN.mp4). A section lasts exactly as long as its voice; the picture follows the voice.
 * No Android imports: tested on the PC (RecT).
 */
final class Cut {
    static final int FS = 48000, FPS = 24;

    static final class Part {
        String kind, key, label, text, take; File wav, mp4; long samples; int frames;
        double speed = 1.0; // 0.27: how much faster than he spoke the section plays (Speed.apply)
        String title = ""; // 0.26: the film's title, written on the opening card (Cover.layout)
        List<double[]> cuts = new ArrayList<>(); // 0.29: what Tighten removed, seconds on the take's clock (Words.toSection)
        double head = 0; // 0.36: a camera section's silence cut from the take's start (s); its picture starts there too (Maker.video)
        File heard; // 0.70: the take as recorded, when wav is its cleaned copy (Clean.apply)
        File photo; String move; // 0.21: the section's photo and its move (Photos.attach, Moves.choose)
    }

    /** Samples in a 16-bit mono WAV written by Wav.java (44-byte header). */
    static long wavSamples(File f) { return f == null || !f.isFile() ? 0 : Math.max(0, (f.length() - 44) / 2); }

    /** Frames at 24 fps for this many samples at 48 kHz, rounded to the nearest frame. */
    static int frames(long samples) { return (int) ((samples * FPS * 2 + FS) / (FS * 2L)); }

    /** Presentation time (µs) of frame i of the film. */
    static long frameUs(long i) { return i * 1_000_000L / FPS; }

    /**
     * The parts, or throws with a sentence naming the first section that has no take.
     * kinds/keys/labels/texts are the film's sections in order (film.js).
     */
    static List<Part> plan(File root, String filmId, String[] kinds, String[] keys, String[] labels, String[] texts) {
        List<Part> out = new ArrayList<>();
        for (int i = 0; i < keys.length; i++) {
            File d = Takes.dir(root, filmId, keys[i]);
            if (d == null) throw new IllegalArgumentException(labels[i] + ": bad section");
            String t = d.isDirectory() ? Takes.picked(d) : "";
            File wav = new File(d, t + ".wav");
            if (t.isEmpty() || wavSamples(wav) == 0) throw new IllegalArgumentException(labels[i] + " has no take yet. Record it first.");
            Part p = new Part();
            p.kind = kinds[i]; p.key = keys[i]; p.label = labels[i]; p.text = texts[i] == null ? "" : texts[i]; p.take = t;
            p.wav = wav; p.samples = wavSamples(wav); p.frames = frames(p.samples);
            File mp4 = new File(d, t + ".mp4");
            p.mp4 = mp4.isFile() && mp4.length() > 0 ? mp4 : null;
            out.add(p);
        }
        if (out.isEmpty()) throw new IllegalArgumentException("The film has no sections.");
        return out;
    }

    static int totalFrames(List<Part> parts) { int n = 0; for (Part p : parts) n += p.frames; return n; }
    static long totalSamples(List<Part> parts) { long n = 0; for (Part p : parts) n += p.samples; return n; }

    /**
     * The source picture's crop and turn: for output texture point (u, v) (0..1, v up), the point to read in the
     * decoded frame, for a frame dw x dh shown turned clockwise by deg (the MP4's rotation flag). The shown picture
     * is cut to 9:16 around its centre, never stretched.
     */
    /** True when a SurfaceTexture matrix (column-major 4x4) swaps the picture's axes: the decoder turned it 90 or 270 degrees. */
    static boolean decoderTurned(float[] m) { return Math.abs(m[0]) < Math.abs(m[1]); }

    static float[] sourceUv(float u, float v, int dw, int dh, int deg) {
        boolean side = deg == 90 || deg == 270;
        double w = side ? dh : dw, h = side ? dw : dh, want = 9.0 / 16.0, a = w / h;
        double su = 1, sv = 1;
        if (a > want) su = want / a; else sv = a / want;
        double x = 0.5 + (u - 0.5) * su, y = 0.5 + (v - 0.5) * sv;
        switch (((deg % 360) + 360) % 360) {
            case 90: return new float[] { (float) (1 - y), (float) x };
            case 180: return new float[] { (float) (1 - x), (float) (1 - y) };
            case 270: return new float[] { (float) y, (float) (1 - x) };
            default: return new float[] { (float) x, (float) y };
        }
    }
}
