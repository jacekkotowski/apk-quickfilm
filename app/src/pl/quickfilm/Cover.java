package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * 0.25: the opening card, as on the desktop (ai-film-lab-v2 film/ffilm/cover.py, the film.yaml shot s00:
 * `src: analysis/title.jpg, duration: 2.0, move: static`). His picture, picked from the gallery or taken like a
 * section's photo, is the film's first 2.0 s: the whole 9:16 picture (cover.fill: filled, never letterboxed, cut to
 * 9:16 around its centre), no move, no 2.5D, no captions; the music, when there is some, already plays under it.
 * Unlike the desktop no title is written on it: his picture is shown as he made it.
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

    /** The opening card's part (2.0 s of silence beside the picture, written once), or null when the film has no cover picture. */
    static Cut.Part part(File root, String filmId) throws IOException {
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
        return p;
    }
}
