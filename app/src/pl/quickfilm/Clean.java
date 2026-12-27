package pl.quickfilm;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * 0.70: a take's voice with the room taken out from under the words. The page puts the microphone's own sound
 * (takeN.raw.wav) through DeepFilterNet3 (js/core/clean.js) and hands it over in pieces (put, done: clean-takeN.pcm); Make
 * film puts that through the same voice chain as the recording (VoiceChain.forFilm) and uses the result, clean-takeN.wav, in
 * place of takeN.wav. The chain hears the take twice and only the second time counts: it learns the room and the voice first,
 * as it does in the 2 s before a take is recorded. The take itself is never changed.
 * Measured on the PC, a real voice with a real room 20 dB under it: pauses at -86 dB under the voice instead of -25, consonants
 * (3-6 and 6-10 kHz) within 0.3 dB of the voice without the room. The filter before the chain was nearer to that voice than
 * after it, at each of three noise levels.
 * No Android imports: tested on the PC (MixT).
 */
final class Clean {
    private Clean() {}

    private static File pcm(File d, String take) { return new File(d, "clean-" + take + ".pcm"); }
    private static File wav(File d, String take) { return new File(d, "clean-" + take + ".wav"); }
    private static boolean newer(File f, File take) { return f.isFile() && f.length() > 0 && f.lastModified() >= take.lastModified(); }

    /** "no take" (nothing to clean: no take, or none of the microphone's own sound), "current" or "needed", for the picked take. */
    static String state(File root, String filmId, String key) {
        File d = Takes.dir(root, filmId, key);
        String t = d == null || !d.isDirectory() ? "" : Takes.picked(d);
        if (t.isEmpty()) return "no take";
        File take = new File(d, t + ".wav"), raw = new File(d, t + ".raw.wav");
        if (Cut.wavSamples(take) == 0 || Cut.wavSamples(raw) != Cut.wavSamples(take)) return "no take";
        return newer(wav(d, t), take) || newer(pcm(d, t), take) ? "current" : "needed";
    }

    /** One piece of the cleaned sound (16-bit little-endian mono 48 kHz) of the picked take, at byte `at`. "ok" or "error:...". */
    static String put(File root, String filmId, String key, String take, long at, byte[] bytes) {
        File d = Takes.dir(root, filmId, key);
        if (d == null || !d.isDirectory()) return "error:no such section";
        if (take == null || !take.equals(Takes.picked(d))) return "error:" + take + " is not the picked take";
        File part = new File(d, "clean.part");
        if (at != 0 && at != part.length()) return "error:a piece is missing";
        try (FileOutputStream o = new FileOutputStream(part, at != 0)) { o.write(bytes); return "ok"; }
        catch (IOException e) { return "error:" + e.getMessage(); }
    }

    /** All pieces are there: as long as the take, or it is refused. */
    static String done(File root, String filmId, String key, String take) {
        File d = Takes.dir(root, filmId, key);
        if (d == null || !d.isDirectory()) return "error:no such section";
        if (take == null || !take.equals(Takes.picked(d))) return "error:" + take + " is not the picked take";
        File part = new File(d, "clean.part"), f = pcm(d, take);
        long want = Cut.wavSamples(new File(d, take + ".wav")) * 2;
        if (want == 0 || part.length() != want) { String s = "error:" + part.length() + " bytes for a take of " + want; part.delete(); return s; }
        f.delete(); wav(d, take).delete();
        return part.renameTo(f) ? "ok" : "error:cannot write " + f.getName();
    }

    /** The sound through the recording's voice chain, as long as it was and with the chain's own small delay, as in takeN.wav. */
    static short[] chain(short[] x) {
        int n = VoiceChain.FRAME;
        VoiceChain c = VoiceChain.forFilm();
        c.begin();
        short[] y = new short[x.length], f = new short[n];
        for (int round = 0; round < 2; round++)
            for (int i = 0; i < x.length; i += n) {
                int k = Math.min(n, x.length - i);
                java.util.Arrays.fill(f, (short) 0);
                System.arraycopy(x, i, f, 0, k);
                c.process(f);
                System.arraycopy(f, 0, y, i, k);
            }
        return y;
    }

    /**
     * Every section whose take was cleaned plays the cleaned voice (p.wav); p.heard stays the take as recorded, where Tighten
     * looks for pauses: the cleaned ones are digital silence, which would move its line between room and voice.
     * A section that fails keeps its take and is named in notes. Returns one line per section that changed.
     */
    static List<String> apply(List<Cut.Part> parts, List<String> notes) {
        List<String> said = new ArrayList<>();
        for (Cut.Part p : parts) {
            if (Cover.KEY.equals(p.kind) || p.take == null || p.take.isEmpty()) continue;
            File d = p.wav.getParentFile(), w = wav(d, p.take), c = pcm(d, p.take);
            try {
                if (newer(c, p.wav)) {
                    byte[] b = java.nio.file.Files.readAllBytes(c.toPath());
                    short[] x = new short[b.length / 2];
                    for (int i = 0; i < x.length; i++) x[i] = (short) ((b[2 * i] & 0xff) | (b[2 * i + 1] << 8));
                    File part = new File(d, "clean.part");
                    Tighten.write(part, chain(x), Cut.FS);
                    w.delete();
                    if (!part.renameTo(w)) throw new IOException("cannot write " + w.getName());
                    c.delete();
                }
                if (!newer(w, p.wav) || Cut.wavSamples(w) != p.samples) continue;
                p.heard = p.wav; p.wav = w;
                said.add(p.label + ": " + w.getName());
            } catch (IOException e) { notes.add(p.label + ": the room was not taken out of your voice (" + e.getMessage() + ")."); }
        }
        return said;
    }
}
