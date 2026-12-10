package pl.quickfilm;

import java.io.File;
import java.util.List;

/**
 * 0.21: a middle section's photo, films/<film>/<key>/photo.jpg, picked from the gallery or taken with the camera
 * (MainActivity copies it there, upright and resized by fit()). No Android imports: tested on the PC (PhotoT).
 */
final class Photos {
    private Photos() {}

    static final String NAME = "photo.jpg";
    /** The 9:16 window at scale 1 is kept this wide: 1.25 x the frame's 1080, so the tightest push (1.22) is still sharp. */
    static final int WINDOW = 1350;
    /** No side longer than this (a GL texture every phone takes). */
    static final int MAX_SIDE = 4096;

    static File file(File root, String filmId, String key) {
        File d = Takes.dir(root, filmId, key);
        return d == null ? null : new File(d, NAME);
    }

    /** The size the photo is kept at (upright w x h in): never larger, the 9:16 window WINDOW wide, no side over MAX_SIDE. */
    static int[] fit(int w, int h) {
        double win = Math.min(w, h * Moves.ASPECT);
        double k = Math.min(1.0, Math.min(WINDOW / Math.max(1.0, win), MAX_SIDE / (double) Math.max(1, Math.max(w, h))));
        return new int[] { Math.max(1, (int) Math.round(w * k)), Math.max(1, (int) Math.round(h * k)) };
    }

    /** BitmapFactory's inSampleSize: the largest halving of w x h that is still at least tw x th. */
    static int sampleSize(int w, int h, int tw, int th) {
        int s = 1;
        while (w / (s * 2) >= tw && h / (s * 2) >= th) s *= 2;
        return s;
    }

    /** Gives each part whose section asks for a photo (moves[i] not empty) its file and move, when the file is there. Returns how many. */
    static int attach(List<Cut.Part> parts, File root, String filmId, String[] moves) {
        int n = 0;
        for (int i = 0; i < parts.size() && i < moves.length; i++) {
            if (moves[i] == null || moves[i].isEmpty()) continue;
            File f = file(root, filmId, parts.get(i).key);
            if (f == null || !f.isFile() || f.length() == 0) continue;
            parts.get(i).photo = f; parts.get(i).move = Moves.clean(moves[i]); n++;
        }
        return n;
    }
}
