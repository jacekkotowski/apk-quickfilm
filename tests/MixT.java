package pl.quickfilm;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/** PC tests for 0.16: pauses shortened (Tighten), the music bed under the voice (Music), the desktop's voice character
 *  (VoiceChain.character), the film's music file (Films). Synthetic signals only. Each test's name is a sentence that must be true. */
public class MixT {
    static int pass = 0, fail = 0;
    static void ok(String sentence, boolean cond, Object detail) {
        if (cond) pass++; else { fail++; System.out.println("FAIL " + sentence + " -> " + detail); }
    }
    static final int FS = 48000;

    static double db(double r) { return 20 * Math.log10(r); }
    static double rms(short[] a, int from, int to) { double s = 0; for (int i = from; i < to; i++) s += (double) a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); }
    static double rms(float[] a, int from, int to) { double s = 0; for (int i = from; i < to; i++) s += (double) a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); }

    /** Speech-like sound at amp for `on` seconds, then a room at roomAmp for `off` seconds, as a list of (on, off) pairs. */
    static short[] talk(double amp, double roomAmp, double... onOff) {
        double total = 0; for (double d : onOff) total += d;
        short[] x = new short[(int) Math.round(total * FS)];
        java.util.Random r = new java.util.Random(7);
        int at = 0;
        for (int k = 0; k < onOff.length; k++) {
            int n = (int) Math.round(onOff[k] * FS);
            for (int i = 0; i < n && at + i < x.length; i++) {
                double v = (k % 2 == 0) ? amp * Math.sin(2 * Math.PI * 180 * (at + i) / FS) : 0;
                v += roomAmp * r.nextGaussian();
                x[at + i] = (short) Math.max(-32768, Math.min(32767, Math.round(v)));
            }
            at += n;
        }
        return x;
    }

    /** The pitch of a steady tone: rising zero crossings per second, in the middle half. */
    static double hz(short[] x, int fs) {
        int a = x.length / 4, b = 3 * x.length / 4, first = -1, last = -1, n = 0;
        for (int i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) { if (first < 0) first = i; else n++; last = i; }
        return n * fs / (double) (last - first);
    }
    static int steepest(short[] x) { int m = 0; for (int i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }

    static short[] sine(double hz, double amp, double seconds) {
        short[] x = new short[(int) Math.round(seconds * FS)];
        for (int i = 0; i < x.length; i++) x[i] = (short) Math.round(amp * Math.sin(2 * Math.PI * hz * i / FS));
        return x;
    }

    static double gainAt(Biquad[] fs, double hz) {
        int n = FS * 2; double si = 0, so = 0;
        for (int i = 0; i < n; i++) {
            double x = 1000 * Math.sin(2 * Math.PI * hz * i / FS), y = x;
            for (Biquad f : fs) y = f.process(y);
            if (i >= FS) { si += x * x; so += y * y; }
        }
        return 10 * Math.log10(so / si);
    }

    /** Music.lufs as 0.16 had it (one double per sample), kept here as the reference. */
    static double lufs016(short[] x, int fs) {
        double[] SB = { 1.53512485958697, -2.69169618940638, 1.19839281085285 }, SA = { -1.69065929318241, 0.73248077421585 };
        double[] HB = { 1.0, -2.0, 1.0 }, HA = { -1.99004745483398, 0.99007225036621 };
        int n = x.length;
        double[] y = new double[n];
        double a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0;
        for (int i = 0; i < n; i++) {
            double v = x[i] / 32768.0;
            double s = SB[0] * v + SB[1] * a1 + SB[2] * a2 - SA[0] * b1 - SA[1] * b2;
            a2 = a1; a1 = v; b2 = b1; b1 = s;
            double h = HB[0] * s + HB[1] * c1 + HB[2] * c2 - HA[0] * d1 - HA[1] * d2;
            c2 = c1; c1 = s; d2 = d1; d1 = h;
            y[i] = h * h;
        }
        int block = (int) (0.4 * fs), step = (int) (0.1 * fs);
        if (n < block) return Double.NaN;
        int m = (n - block) / step + 1;
        double[] z = new double[m];
        double run = 0; for (int i = 0; i < block; i++) run += y[i];
        for (int b = 0; b < m; b++) {
            if (b > 0) { for (int i = (b - 1) * step; i < b * step; i++) run -= y[i]; for (int i = (b - 1) * step + block; i < b * step + block; i++) run += y[i]; }
            z[b] = Math.max(0, run) / block;
        }
        double sum = 0; int k = 0;
        for (double v : z) if (-0.691 + 10 * Math.log10(v + 1e-30) > -70) { sum += v; k++; }
        if (k == 0) return Double.NaN;
        double rel = -0.691 + 10 * Math.log10(sum / k) - 10;
        sum = 0; k = 0;
        for (double v : z) { double l = -0.691 + 10 * Math.log10(v + 1e-30); if (l > -70 && l > rel) { sum += v; k++; } }
        return k == 0 ? Double.NaN : -0.691 + 10 * Math.log10(sum / k);
    }

    static File wav(File dir, String name, short[] x) throws Exception {
        File f = new File(dir, name); Tighten.write(f, x, FS); return f;
    }

    public static void main(String[] a) throws Exception {
        // ---------------------------------------------------------------- pauses (Tighten, the desktop's tighten.py)
        short[] x = talk(8000, 30, 2.0, 1.5, 2.0);
        List<double[]> q = Tighten.quiet(Tighten.levels(x, FS), Tighten.OVER);
        List<double[]> c = Tighten.cuts(q, x.length / (double) FS);
        short[] y = Tighten.splice(x, FS, c);
        double pause = 1.5 - (x.length - y.length) / (double) FS;
        ok("a 1.5 s pause between two sentences is shortened to 0.4 s (within one 50 ms window)", c.size() == 1 && Math.abs(pause - 0.4) <= 0.05, c.size() + " cuts, pause now " + pause);
        ok("the sentences either side of the pause are kept whole", Math.abs(rms(y, 0, 2 * FS - 2400) - rms(x, 0, 2 * FS - 2400)) < 1, rms(y, 0, 2 * FS) + " vs " + rms(x, 0, 2 * FS));

        short[] s2 = talk(8000, 30, 2.0, 0.5, 2.0);
        ok("a pause of 0.5 s (a breath, under 0.6 s) is kept", Tighten.cuts(Tighten.quiet(Tighten.levels(s2, FS), Tighten.OVER), s2.length / (double) FS).isEmpty(), "cut");

        short[] lead = talk(8000, 30, 0.0, 1.0, 2.0, 1.5);   // 1 s of room, 2 s of voice, 1.5 s of room
        ok("a pause at the take's start or end is kept (the desktop cuts only pauses inside)", Tighten.cuts(Tighten.quiet(Tighten.levels(lead, FS), Tighten.OVER), lead.length / (double) FS).isEmpty(),
            Tighten.quiet(Tighten.levels(lead, FS), Tighten.OVER).size() + " quiet spans");

        short[] flat = talk(400, 200, 2.0, 1.5, 2.0);
        ok("nothing is cut when voice and room are under 12 dB apart", Tighten.quiet(Tighten.levels(flat, FS), Tighten.OVER).isEmpty(), "quiet found");

        short[] loud = talk(8000, 800, 2.0, 1.5, 2.0);   // a noisy room, still 17 dB under the voice
        short[] ly = Tighten.splice(loud, FS, Tighten.cuts(Tighten.quiet(Tighten.levels(loud, FS), Tighten.OVER), loud.length / (double) FS));
        List<double[]> lc = Tighten.cuts(Tighten.quiet(Tighten.levels(loud, FS), Tighten.OVER), loud.length / (double) FS);
        int join = lc.isEmpty() ? 0 : (int) Math.round(lc.get(0)[0] * FS);
        ok("each join fades to silence over 5 ms, so the cut makes no click", join > 0 && ly.length < loud.length && Math.abs(ly[join - 1]) <= 1 && Math.abs(ly[join]) <= 1,
            ly[join - 1] + " / " + ly[join]);

        File root = Files.createTempDirectory("mixt").toFile();
        File d = new File(root, "s1"); d.mkdirs();
        File take = wav(d, "take1.wav", x);
        long before = take.length();
        File cam = wav(d, "take2.wav", x);
        Cut.Part voice = new Cut.Part(); voice.label = "1"; voice.take = "take1"; voice.wav = take; voice.samples = x.length; voice.frames = Cut.frames(x.length);
        Cut.Part camera = new Cut.Part(); camera.label = "Intro"; camera.take = "take2"; camera.wav = cam; camera.mp4 = new File(d, "take2.mp4"); camera.samples = x.length; camera.frames = Cut.frames(x.length);
        List<Cut.Part> parts = new ArrayList<>(); parts.add(camera); parts.add(voice);
        List<String> said = Tighten.apply(parts);
        ok("a voice section is shortened into tight-take1.wav and the film uses that copy", voice.wav.getName().equals("tight-take1.wav") && voice.samples == Cut.wavSamples(voice.wav) && voice.samples < x.length, voice.wav + " " + voice.samples);
        ok("the take itself is never changed", take.length() == before, take.length() + " vs " + before);
        ok("a camera section is left alone (a cut there would jump the face)", camera.wav == cam && camera.samples == x.length, camera.wav);
        ok("the shortening is reported in one line per section", said.size() == 1 && said.get(0).startsWith("1: 1 pause(s) shortened, 1.1 s"), said);

        // ---------------------------------------------------------------- 0.36: silence before the first word and after the last
        double[] e1 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 3.0, 2.0), FS), 5.0);
        ok("a take that opens with 3 s of silence starts 0.2 s before the first word", e1 != null && Math.abs(e1[0] - 2.8) <= 0.05 && Math.abs(e1[1] - 5.0) <= 0.05, e1 == null ? "null" : e1[0] + ".." + e1[1]);
        double[] e2 = Tighten.ends(Tighten.levels(talk(8000, 30, 2.0, 2.5), FS), 4.5);
        ok("silence after the last word is cut to 0.2 s", e2 != null && Math.abs(e2[0]) <= 0.05 && Math.abs(e2[1] - 2.2) <= 0.05, e2 == null ? "null" : e2[0] + ".." + e2[1]);
        double[] e3 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 1.0, 0.1, 2.0, 2.0), FS), 5.1);
        ok("a click under 0.15 s in the silence before the first word (the tap on Start take) is not taken for speech", e3 != null && Math.abs(e3[0] - 2.9) <= 0.05, e3 == null ? "null" : e3[0] + ".." + e3[1]);
        // 0.38, his phone (2026-12-20): a grunt, then 2-3 s of silence, kept at the start of a camera take; his choice "cut it".
        double[] g1 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 0.5, 0.3, 2.5, 2.0), FS), 5.3);
        ok("a grunt under 0.5 s with 1 s or more of silence after it is no first word: the take starts 0.2 s before the words after it", g1 != null && Math.abs(g1[0] - 3.1) <= 0.05, g1 == null ? "null" : g1[0] + ".." + g1[1]);
        double[] g2 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 0.3, 0.4, 1.2, 0.3, 1.5, 2.0), FS), 5.7);
        ok("two such sounds, each followed by a long silence, are both cut", g2 != null && Math.abs(g2[0] - 3.5) <= 0.05, g2 == null ? "null" : g2[0] + ".." + g2[1]);
        double[] g3 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 0.5, 0.3, 0.5, 2.0), FS), 3.3);
        ok("a short first word followed by a pause under 1 s is kept (it is a word, not a grunt)", g3 != null && Math.abs(g3[0] - 0.3) <= 0.05, g3 == null ? "null" : g3[0] + ".." + g3[1]);
        double[] g4 = Tighten.ends(Tighten.levels(talk(8000, 30, 0.0, 1.0, 0.3, 1.0), FS), 2.3);
        ok("a short sound that is the only sound in the take is kept", g4 != null && Math.abs(g4[0] - 0.8) <= 0.05 && Math.abs(g4[1] - 1.5) <= 0.05, g4 == null ? "null" : g4[0] + ".." + g4[1]);
        ok("nothing is trimmed when voice and room are under 12 dB apart", Tighten.ends(Tighten.levels(talk(400, 200, 0.0, 3.0, 2.0), FS), 5.0) == null, "trimmed");

        short[] cx = talk(8000, 30, 0.0, 3.0, 2.0, 1.0);   // 3 s of silence, 2 s of his words, 1 s of silence
        File cTake = wav(d, "take3.wav", cx); long cBefore = cTake.length();
        Cut.Part cam2 = new Cut.Part(); cam2.label = "Outro"; cam2.take = "take3"; cam2.wav = cTake; cam2.mp4 = new File(d, "take3.mp4"); cam2.samples = cx.length; cam2.frames = Cut.frames(cx.length);
        short[] vx = talk(8000, 30, 0.0, 2.0, 2.0, 1.5, 2.0, 2.0);   // silence, words, a 1.5 s pause, words, silence
        File vTake = wav(d, "take4.wav", vx);
        Cut.Part voice2 = new Cut.Part(); voice2.label = "2"; voice2.take = "take4"; voice2.wav = vTake; voice2.samples = vx.length; voice2.frames = Cut.frames(vx.length);
        List<Cut.Part> trim2 = new ArrayList<>(); trim2.add(cam2); trim2.add(voice2);
        List<String> said2 = Tighten.apply(trim2);
        ok("a camera section loses its silence at both ends: its sound is 2.4 s and its picture starts 2.8 s into the take", cam2.wav.getName().equals("tight-take3.wav") && Math.abs(cam2.samples / (double) FS - 2.4) <= 0.1 && Math.abs(cam2.head - 2.8) <= 0.05,
            cam2.samples / (double) FS + " s, head " + cam2.head);
        ok("a camera section keeps its pauses inside (a cut there would jump the face)", cam2.cuts.size() == 2, cam2.cuts.size() + " cuts");
        ok("the camera take itself is never changed", cTake.length() == cBefore, cTake.length());
        ok("a voice section loses its silence at both ends and the middle of its long pause: 4.4 s + 0.4 s of pause", Math.abs(voice2.samples / (double) FS - 4.8) <= 0.1 && voice2.cuts.size() == 3 && voice2.head == 0,
            voice2.samples / (double) FS + " s, " + voice2.cuts.size() + " cuts, head " + voice2.head);
        double w = Words.toSection(2.0, voice2.cuts, 1.0);
        ok("his first word, 2.0 s into the take, is 0.2 s into the section", Math.abs(w - 0.2) <= 0.05, w);
        ok("the trim is reported for both sections", said2.size() == 2 && said2.get(0).startsWith("Outro: ") && said2.get(0).contains("start 2.8 s"), said2);

        // ---------------------------------------------------------------- music (Music, the desktop's audio.py)
        double l = Music.lufs(sine(1000, 32768 * 0.1, 5), FS);
        ok("a 1 kHz sine at -20 dBFS reads -23.0 LUFS (EBU R128, one channel), within 0.2", Math.abs(l + 23.0) <= 0.2, l);
        ok("silence has no loudness", Double.isNaN(Music.lufs(new short[FS * 3], FS)), "not NaN");
        ok("the music is brought to the voice's loudness", Math.abs(Music.gainDb(-30, -18) - 12) < 1e-9, Music.gainDb(-30, -18));
        ok("the lift is at most 30 dB and the cut at most 20 dB", Music.gainDb(-80, -10) == 30 && Music.gainDb(0, -40) == -20, Music.gainDb(-80, -10) + " " + Music.gainDb(0, -40));

        short[] track = new short[FS * 10];
        short[] tone = sine(440, 8000, 8);
        System.arraycopy(tone, 0, track, FS, tone.length);   // 1 s of silence, 8 s of music, 1 s of silence
        int[] span = Music.audible(track, FS, Music.lufs(track, FS));
        ok("the track's quiet head and tail are cut off", Math.abs(span[0] - FS) <= FS / 20 && Math.abs(span[1] - 9 * FS) <= FS / 20, span[0] + ".." + span[1]);

        short[] steady = sine(440, 8000, 10);
        float[] bed = Music.bed(steady, new int[] { 0, steady.length }, FS * 25, FS);
        double r0 = rms(bed, FS, 2 * FS), r1 = rms(bed, (int) (6.5 * FS), (int) (7.5 * FS));
        ok("a 10 s track is repeated to fill a 25 s film, with no hole at the 5 s crossfade", rms(bed, 23 * FS, 24 * FS) > 0.5 * r0 && Math.abs(db(r1 / r0)) < 3.5, db(r1 / r0) + " dB in the crossfade");
        float[] longBed = Music.bed(sine(440, 8000, 15), new int[] { 0, 15 * FS }, FS * 200, FS);
        ok("after 12 repeats the music stops (as the desktop's MUSIC_MAX_REPEATS)", rms(longBed, 190 * FS, 199 * FS) == 0 && rms(longBed, 100 * FS, 101 * FS) > 0, rms(longBed, 190 * FS, 199 * FS));

        double key = -12;
        double thr = Music.threshold(Music.DUCK, key);
        ok("music_duck 0.5 puts the duck threshold 10.67 dB under the voice, as the desktop's duck_threshold (8 dB down at ratio 4)", Math.abs(db(thr) - (key - 8 / 0.75)) < 1e-6, db(thr));
        short[] v = new short[FS * 8];
        short[] spk = sine(200, 32768 * Math.pow(10, key / 20) * Math.sqrt(2), 3);
        System.arraycopy(spk, 0, v, 4 * FS, spk.length);   // silent 0-4 s, talking 4-7 s, silent 7-8 s
        float[] mbed = new float[v.length]; for (int i = 0; i < v.length; i++) mbed[i] = (float) (0.05 * Math.sin(2 * Math.PI * 3000.0 * i / FS));
        short[] mixed = v.clone();
        Music.mix(mixed, mbed, FS, 0, key);
        short[] musicOnly = new short[v.length]; for (int i = 0; i < v.length; i++) musicOnly[i] = (short) (mixed[i] - v[i]);
        double quietPart = rms(musicOnly, (int) (2.5 * FS), (int) (3.5 * FS)), talkPart = rms(musicOnly, (int) (5 * FS), (int) (6 * FS));
        // Reference measured with ffmpeg 6.1.1 on the same signals (sidechaincompress threshold=10^((-12-10.667)/20):ratio=4:
        // attack=5:release=350:makeup=1, volumedetect 2.5-3.5 s and 5-6 s): -41.1 and -51.1 dB, so 10.0 dB.
        ok("while he talks the music ducks as ffmpeg's sidechaincompress does: 10.0 dB lower (within 0.5 dB)", Math.abs(db(talkPart / quietPart) + 10.0) < 0.5, db(talkPart / quietPart));
        ok("the music is at music_volume 0.6 of its level in a pause", Math.abs(quietPart / 32768 / (0.05 / Math.sqrt(2)) - 0.6) < 0.02, quietPart / 32768 / (0.05 / Math.sqrt(2)));
        ok("the music fades in over 2 s (silent at the first sample, half at 1 s)", Math.abs(musicOnly[0]) <= 1 && Math.abs(rms(musicOnly, FS - 2400, FS + 2400) / quietPart - 0.5) < 0.05,
            rms(musicOnly, FS - 2400, FS + 2400) / quietPart);
        ok("the voice's key level is its 90th percentile window", Math.abs(Music.keyDb(sine(200, 32768 * 0.25 * Math.sqrt(2), 3), FS) - db(0.25)) < 0.1, Music.keyDb(sine(200, 32768 * 0.25 * Math.sqrt(2), 3), FS));

        short[] st = new short[44100 * 2 * 2];
        for (int i = 0; i < 44100 * 2; i++) { st[2 * i] = 1000; st[2 * i + 1] = 3000; }
        short[] mono = Music.toMono48k(st, 2, 44100);
        ok("stereo 44.1 kHz becomes mono 48 kHz: two channels averaged, 2 s still 2 s", mono.length == 2 * FS && mono[FS] == 2000, mono.length + " " + mono[FS]);

        // 0.18: the music is read piece by piece, only as much as the film needs (0.17 ran out of memory on his phone).
        java.util.Random rr = new java.util.Random(3);
        for (int[] rc : new int[][] { { 44100, 2 }, { 48000, 2 }, { 22050, 1 }, { 32000, 6 } }) {
            int rate = rc[0], chn = rc[1];
            short[] in = new short[rate * 3 * chn + chn * 17];
            for (int i = 0; i < in.length; i++) in[i] = (short) (rr.nextInt(20000) - 10000);
            short[] whole = Music.toMono48k(in, chn, rate);
            Music.Mono48k r = new Music.Mono48k(chn, rate, Long.MAX_VALUE);
            for (int at = 0, step = 1031 * chn; at < in.length; at += step) r.feed(in, at, Math.min(step, in.length - at));
            short[] pieces = r.finish();
            ok("read in pieces, " + rate + " Hz " + chn + " ch is the same mono 48 kHz as read whole", java.util.Arrays.equals(whole, pieces), pieces.length + " vs " + whole.length);
        }
        short[] noisy = talk(6000, 300, 2.3, 1.1, 4.0, 0.77);
        ok("the loudness summed per 100 ms step is the 0.16 loudness (within 0.0001 dB)", Math.abs(Music.lufs(noisy, FS) - lufs016(noisy, FS)) < 1e-4, Music.lufs(noisy, FS) + " vs " + lufs016(noisy, FS));
        short[] longIn = new short[44100 * 2 * 20];
        Music.Mono48k capped = new Music.Mono48k(2, 44100, 5 * FS);
        for (int at = 0; at < longIn.length && !capped.full(); at += 8192) capped.feed(longIn, at, Math.min(8192, longIn.length - at));
        short[] five = capped.finish();
        ok("a 20 s track read for a 5 s need keeps only 5 s and says it is full", five.length == 5 * FS && capped.full(), five.length);
        ok("the music needed is the film plus 60 s (its quiet start may be cut off)", Music.needed(2 * FS) == 62L * FS, Music.needed(2 * FS));

        File d2 = new File(root, "s2"); d2.mkdirs();
        Cut.Part p1 = new Cut.Part(); p1.wav = wav(d2, "take1.wav", sine(200, 5000, 1.0)); p1.samples = FS;
        Cut.Part p2 = new Cut.Part(); p2.wav = wav(d2, "take2.wav", sine(200, 5000, 0.5)); p2.samples = FS;   // a short file: silence after
        List<Cut.Part> two = new ArrayList<>(); two.add(p1); two.add(p2);
        short[] all = Music.voices(two);
        ok("the voices are joined in order, each as long as its section", all.length == 2 * FS && all[FS + FS / 4 + 7] != 0 && all[FS + FS * 3 / 4] == 0, all.length);
        File out = new File(d2, "sound.wav");
        Cut.Part sound = Music.under(two, sine(440, 8000, 4), out);
        ok("the film's sound with music is one WAV exactly as long as all sections", sound.wav.equals(out) && Cut.wavSamples(out) == 2 * FS && sound.samples == 2 * FS, Cut.wavSamples(out));
        short[] back = Tighten.read(out);
        ok("the music is in the film's sound under the voice", rms(back, FS / 2, FS) > rms(all, FS / 2, FS) * 1.001 || rms(back, FS + FS * 3 / 4, 2 * FS - 100) > 0, rms(back, FS + FS * 3 / 4, 2 * FS - 100));

        // ---------------------------------------------------------------- the desktop's VOICE_CHARACTER (audio.py:192)
        Biquad[] ch = VoiceChain.character(FS);
        ok("the voice character lifts the chest by 2 dB (lowshelf 180 Hz, measured at 40 Hz, within 0.3)", Math.abs(gainAt(ch, 40) - 2) < 0.3, gainAt(ch, 40));
        ok("the voice character lifts consonants by 2 dB at 3200 Hz (within 0.3)", Math.abs(gainAt(ch, 3200) - 2) < 0.3, gainAt(ch, 3200));
        ok("the voice character softens the top by 2.5 dB (highshelf 9000 Hz, measured at 20 kHz, within 0.3)", Math.abs(gainAt(ch, 20000) + 2.5) < 0.3, gainAt(ch, 20000));
        ok("the voice character leaves 1 kHz almost alone (within 0.6 dB)", Math.abs(gainAt(ch, 1000)) < 0.6, gainAt(ch, 1000));
        VoiceChain with = VoiceChain.forFilm(), without = VoiceChain.forFilm(); without.characterOn = false;
        double[] bands = new double[2];
        for (int run = 0; run < 2; run++) {
            VoiceChain vc = run == 0 ? with : without;
            short[] sig = sine(3200, 3000, 3);
            for (int f = 0; f + VoiceChain.FRAME <= sig.length; f += VoiceChain.FRAME) { short[] fr = java.util.Arrays.copyOfRange(sig, f, f + VoiceChain.FRAME); vc.process(fr); System.arraycopy(fr, 0, sig, f, fr.length); }
            bands[run] = rms(sig, 2 * FS, 3 * FS);
        }
        ok("the film chain applies the character (3200 Hz comes out louder with it than without)", bands[0] > bands[1] * 1.05, db(bands[0] / bands[1]) + " dB");

        // ---------------------------------------------------------------- the film's music file (Films)
        File mf = Films.musicFile(root, "abc");
        ok("a film's music is kept at films/<id>/music/track", mf != null && mf.getPath().endsWith("films" + File.separator + "abc" + File.separator + "music" + File.separator + "track"), mf);
        ok("a bad film id has no music file", Films.musicFile(root, "../x") == null, "not null");
        ok("a film without music has an empty music name", Films.musicName(root, "abc").isEmpty(), Films.musicName(root, "abc"));
        mf.getParentFile().mkdirs(); Files.write(mf.toPath(), new byte[] { 1, 2, 3 });
        Films.musicSetName(root, "abc", "Lato – Vivaldi.mp3");
        ok("the music's name is kept as he picked it", Films.musicName(root, "abc").equals("Lato – Vivaldi.mp3"), Films.musicName(root, "abc"));
        // 0.58 (his ask): a new film starts with the last music and cover he chose
        File r8 = Files.createTempDirectory("qf-last").toFile();
        ok("with no film before it a new film starts with nothing", Films.inherit(r8, "n0").equals(""), Films.inherit(r8, "n0"));
        String[] ids8 = { "old", "newer", "off" };
        for (int i = 0; i < 3; i++) {
            Films.save(r8, ids8[i], "{\"cover\":" + (i < 2) + "}");
            File m8 = Films.musicFile(r8, ids8[i]), c8 = Cover.file(r8, ids8[i]);
            m8.getParentFile().mkdirs(); c8.getParentFile().mkdirs();
            if (i < 2) { Files.write(m8.toPath(), new byte[] { (byte) i }); Films.musicSetName(r8, ids8[i], ids8[i] + ".mp3"); m8.setLastModified(1000000L * (i + 1)); }
            Files.write(c8.toPath(), new byte[] { (byte) (10 + i) }); c8.setLastModified(1000000L * (i + 1));
        }
        ok("after the update the newest music and the newest cover in use come along (a cover switched off does not)", Films.inherit(r8, "n1").equals("music cover")
            && Films.musicName(r8, "n1").equals("newer.mp3") && Files.readAllBytes(Films.musicFile(r8, "n1").toPath())[0] == 1 && Files.readAllBytes(Cover.file(r8, "n1").toPath())[0] == 11, Films.musicName(r8, "n1"));
        Films.setLast(r8, Films.MUSIC, "old");
        ok("the music he chose last wins, in whichever film he chose it", Films.inherit(r8, "n2").equals("music cover") && Films.musicName(r8, "n2").equals("old.mp3"), Films.musicName(r8, "n2"));
        Films.musicRemove(r8, "n2");
        ok("the new film has its own copy: taking it out leaves the other film's music", Films.musicName(r8, "old").equals("old.mp3"), Films.musicName(r8, "old"));
        Films.setLast(r8, Films.MUSIC, null); Films.setLast(r8, Films.COVER, null);
        ok("No music and No cover are choices too: the next film starts with neither", Films.inherit(r8, "n3").equals("") && Films.musicName(r8, "n3").isEmpty() && !Cover.file(r8, "n3").exists(), Films.inherit(r8, "n3"));
        ok("a bad id inherits nothing", Films.inherit(r8, "../x").startsWith("error:"), Films.inherit(r8, "../x"));
        ok("a film he has not named shows the cover picture alone, a named one its title", Cover.part(r8, "old", "Untitled film").title.isEmpty() && Cover.part(r8, "old", "Bread").title.equals("Bread"), Cover.part(r8, "old", "Untitled film").title);

        // ---------------------------------------------------------------- 0.60: the finished film stays with its film (Made)
        File r60 = Files.createTempDirectory("qf-made").toFile(); new File(r60, "made").mkdirs();
        ok("a film that was not made yet has nothing to watch", Made.get(r60, "f1").equals("") && Made.get(r60, "../x").equals("") && Made.file(r60, "../x") == null, Made.get(r60, "f1"));
        String j60 = Made.json("f1", "Zupa \"dnia\".mp4", "Movies/QuickFilm/Zupa.mp4", "content://media/1", 172.34, 48100000L, 1700000000000L, java.util.Arrays.asList("Section 2: no slide.\nBye"));
        Made.keep(r60, "f1", j60);
        ok("a finished film whose file is gone has nothing to watch either", Made.get(r60, "f1").equals(""), Made.get(r60, "f1"));
        Files.write(Made.file(r60, "f1").toPath(), new byte[] { 1 });
        java.util.Map<String, Object> m60 = Json.obj(Json.parse(Made.get(r60, "f1")));
        ok("a finished film is found again by its film's id, with its length, its place in the gallery and what was said about it", m60 != null && Json.str(m60, "file").equals("made/f1.mp4")
            && Json.str(m60, "seconds").equals("172.3") && Json.str(m60, "name").equals("Zupa \"dnia\".mp4") && Json.str(m60, "uri").equals("content://media/1")
            && Json.str(Json.list(m60.get("notes")).get(0)).equals("Section 2: no slide.\nBye"), Made.get(r60, "f1"));
        ok("a film with the same title does not show the other one's film", Made.get(r60, "f2").equals(""), Made.get(r60, "f2"));
        ok("the gallery gets the film's title, or QuickFilm when no file may be called so", Made.name(" Zażółć ").equals("Zażółć.mp4") && Made.name("a/b").equals("QuickFilm.mp4") && Made.name(null).equals("QuickFilm.mp4"), Made.name("a/b"));
        // films made before 0.60 are made/<title>.mp4
        Files.write(new File(r60, "made/Chleb.mp4").toPath(), new byte[] { 7, 7 }); new File(r60, "made/Chleb.mp4").setLastModified(1700000000000L);
        Films.save(r60, "f3", "{\"title\":\"Chleb\",\"created\":\"2023-11-15T00:00:00.000Z\"}");
        ok("an older film file is not given to a film started after it was made", Made.get(r60, "f3").equals("") && new File(r60, "made/Chleb.mp4").isFile(), Made.get(r60, "f3"));
        Films.save(r60, "f3", "{\"title\":\"Chleb\",\"created\":\"2023-11-01T00:00:00.000Z\"}"); Films.save(r60, "f4", "{\"title\":\"Chleb\",\"created\":\"2023-11-01T00:00:00.000Z\"}");
        ok("nor to one of two films with that title", Made.get(r60, "f3").equals("") && Made.get(r60, "f4").equals(""), Made.get(r60, "f3"));
        Films.remove(r60, "f4");
        ok("the only film with that title gets it, and it is not kept twice", Json.str(Json.obj(Json.parse(Made.get(r60, "f3"))), "where").equals("Movies/QuickFilm/Chleb.mp4") && Made.file(r60, "f3").length() == 2
            && !new File(r60, "made/Chleb.mp4").exists(), Made.get(r60, "f3"));
        // ---------------------------------------------------------------- 0.66: a deleted film leaves nothing in the app
        File r66 = Files.createTempDirectory("qf-delete").toFile(); new File(r66, "made").mkdirs();
        for (String f66 : new String[] { "a1", "a2" }) {
            Films.save(r66, f66, "{\"title\":\"" + f66 + "\",\"cover\":true}");
            for (String n66 : new String[] { "intro/take1.wav", "intro/take1.raw.wav", "s1/take2.mp4", "s1/slide/step0.png", "s1/depth.png", "music/sound.wav", "music/track", "cover/photo.jpg" }) {
                File t66 = new File(r66, "films/" + f66 + "/" + n66); t66.getParentFile().mkdirs(); Files.write(t66.toPath(), f66.getBytes());
            }
            Films.musicSetName(r66, f66, f66 + ".mp3"); Files.write(Made.file(r66, f66).toPath(), new byte[] { 1 });
        }
        Films.setLast(r66, Films.MUSIC, "a1"); Films.setLast(r66, Films.COVER, "a1");
        String gone66 = Films.remove(r66, "a1");
        ok("deleting a film deletes its takes, slides, music and the app's copy of the finished film", gone66.equals("ok") && !new File(r66, "films/a1").exists() && !Made.file(r66, "a1").exists() && Films.load(r66, "a1").isEmpty(), gone66);
        ok("the other film keeps everything", new File(r66, "films/a2/intro/take1.wav").length() == 2 && new File(r66, "films/a2/s1/slide/step0.png").isFile() && Films.musicName(r66, "a2").equals("a2.mp3") && Made.file(r66, "a2").isFile(), Films.list(r66));
        ok("the music and cover he chose last still come to a new film after their film was deleted", Films.inherit(r66, "a3").equals("music cover") && Films.musicName(r66, "a3").equals("a1.mp3")
            && new String(Files.readAllBytes(Cover.file(r66, "a3").toPath())).equals("a1") && Films.list(r66).equals("[\"a2\"]"), Films.musicName(r66, "a3") + " " + Films.list(r66));
        Films.setLast(r66, Films.MUSIC, "a2");
        ok("music he chose later takes its place, and the old one is not kept", Films.musicName(r66, Films.KEPT).isEmpty() && !Films.musicFile(r66, Films.KEPT).exists() && Films.inherit(r66, "a4").equals("music cover") && Films.musicName(r66, "a4").equals("a2.mp3"), Films.musicName(r66, "a4"));
        Films.save(r66, "b1", "{\"title\":\"Zur\",\"created\":\"2023-11-01T00:00:00.000Z\"}"); Files.write(new File(r66, "made/Zur.mp4").toPath(), new byte[] { 5 }); Films.remove(r66, "b1");
        ok("a finished film from before 0.60 goes with its film too", !new File(r66, "made/Zur.mp4").exists() && !Made.file(r66, "b1").exists() && !new File(r66, "films/b1").exists(), Films.list(r66));
        ok("deleting with a bad id touches nothing", Films.remove(r66, "../made").startsWith("error:") && Films.remove(r66, "").startsWith("error:") && Films.remove(r66, null).startsWith("error:") && Made.file(r66, "a2").isFile(), Films.list(r66));

        // ---------------------------------------------------------------- 0.67: what films deleted before 0.66 left behind
        File r67 = Files.createTempDirectory("qf-clean").toFile(); new File(r67, "made").mkdirs();
        ok("with nothing left behind the clean-up says nothing", Films.clean(new File(r67, "empty")).isEmpty(), "");
        String[] all67 = { "here", "dead1", "dead2", "half", "bad" };
        for (String f67 : all67) {
            for (String n67 : new String[] { "intro/take1.wav", "s1/slide/step0.png", "music/track" }) {
                File t67 = new File(r67, "films/" + f67 + "/" + n67); t67.getParentFile().mkdirs(); Files.write(t67.toPath(), new byte[1000]);
            }
            Films.musicSetName(r67, f67, f67);
        }
        Films.save(r67, "here", "{\"title\":\"Here\",\"created\":\"2023-11-10T00:00:00.000Z\"}");
        Films.write(new File(r67, "films/bad.json"), "not a film");                      // a film that cannot be read is still in the list
        Files.write(new File(r67, "films/half.json.part").toPath(), new byte[] { '{' });  // a save that was cut off: the film is not deleted
        Files.write(Made.file(r67, "here").toPath(), new byte[7]); Files.write(Made.file(r67, "dead2").toPath(), new byte[5000]); Files.write(Made.file(r67, "fmabc12345xyz").toPath(), new byte[5000]);
        Films.setLast(r67, Films.MUSIC, "dead1");
        String c67 = Films.clean(r67); java.util.Map<String, Object> m67 = Json.obj(Json.parse(c67));
        ok("films that are no longer in the list lose what they left, and it is counted", !new File(r67, "films/dead1").exists() && !new File(r67, "films/dead2").exists() && !Made.file(r67, "dead2").exists() && !Made.file(r67, "fmabc12345xyz").exists()
            && Json.str(m67, "films").equals("3") && Json.str(m67, "bytes").equals("15005"), c67);
        ok("a film in the list, one that cannot be read and one whose save was cut off keep everything", new File(r67, "films/here/intro/take1.wav").length() == 1000 && Made.file(r67, "here").length() == 7
            && new File(r67, "films/bad/s1/slide/step0.png").isFile() && new File(r67, "films/half/intro/take1.wav").isFile() && Films.list(r67).equals("[\"bad\",\"here\"]"), Films.list(r67));
        ok("the music he chose last is kept from a film deleted before too", Films.inherit(r67, "n1").contains("music") && Films.musicName(r67, "n1").equals("dead1"), Films.musicName(r67, "n1"));
        new File(r67, "films/dead9/intro").mkdirs();
        ok("it is done once: later starts delete nothing", Films.clean(r67).isEmpty() && new File(r67, "films/dead9").exists(), "");
        // finished films from before 0.60 are named by a title, which he may have changed since
        File r68 = Files.createTempDirectory("qf-old").toFile(); new File(r68, "made").mkdirs();
        File o68 = new File(r68, "made/Stary film.mp4"), y68 = new File(r68, "made/Nowszy.mp4");
        Files.write(o68.toPath(), new byte[10]); o68.setLastModified(1690000000000L); Files.write(y68.toPath(), new byte[20]); y68.setLastModified(1700000000000L);
        Films.save(r68, "here", "{\"title\":\"Here\",\"created\":\"2023-11-10T00:00:00.000Z\"}");
        String c68 = Films.clean(r68);
        ok("an older finished film goes only when it is older than every film in the list: a newer one may belong to a film he has renamed", !o68.exists() && y68.isFile() && c68.contains("\"bytes\":10"), c68);
        File r69 = Files.createTempDirectory("qf-noread").toFile(); new File(r69, "films/x1/intro").mkdirs(); new File(r69, "made").mkdirs();
        File o69 = new File(r69, "made/Stary film.mp4"); Files.write(o69.toPath(), new byte[10]); o69.setLastModified(1L); Films.save(r69, "here", "not a film");
        Films.clean(r69);
        ok("nor when a film in the list cannot be read", o69.isFile() && !new File(r69, "films/x1").exists(), "");

        // ---------------------------------------------------------------- 0.62: a finished film is finished, whatever the gallery says
        class Shelf implements Made.Gallery {
            final java.util.List<String> asked = new java.util.ArrayList<>(); int refuse; String full;
            public String[] put(File f, String n) throws java.io.IOException {
                asked.add(n);
                if (full != null) throw new java.io.IOException(full);
                if (asked.size() <= refuse) throw new IllegalStateException("Failed to build unique file");
                return new String[] { "content://media/" + asked.size(), n.equals("Rosół.mp4") ? "Rosół (1).mp4" : n };
            }
        }
        java.util.List<String> told62 = java.util.Arrays.asList("2: the photo is flat.");
        Files.write(Made.file(r60, "g1").toPath(), new byte[] { 1, 2, 3 });
        Shelf shelf1 = new Shelf();
        String name1 = Made.publish(r60, "g1", "Rosół.mp4", "2026-12-25 13.05", 40.12, 7L, told62, shelf1);
        java.util.Map<String, Object> made1 = Json.obj(Json.parse(Made.get(r60, "g1")));
        ok("a finished film goes to the gallery under its title, and is remembered as the gallery calls it", name1.equals("Rosół (1).mp4") && shelf1.asked.toString().equals("[Rosół.mp4]") && Json.str(made1, "where").equals("Movies/QuickFilm/Rosół (1).mp4")
            && Json.str(made1, "uri").equals("content://media/1") && Json.str(made1, "refused").isEmpty() && Json.str(made1, "bytes").equals("3") && Json.str(Json.list(made1.get("notes")).get(0)).equals("2: the photo is flat."), Made.get(r60, "g1"));
        Shelf shelf2 = new Shelf(); shelf2.refuse = 1;
        String name2 = Made.publish(r60, "g1", "Rosół.mp4", "2026-12-25 13.05", 40.12, 8L, told62, shelf2);
        ok("a title the gallery takes no more films of gets the day and time, so the film is in the gallery all the same", name2.equals("Rosół 2026-12-25 13.05.mp4") && Json.str(Json.obj(Json.parse(Made.get(r60, "g1"))), "where").equals("Movies/QuickFilm/Rosół 2026-12-25 13.05.mp4"), name2 + " " + Made.get(r60, "g1"));
        Shelf shelf3 = new Shelf(); shelf3.refuse = 2;
        String name3 = Made.publish(r60, "g1", "Rosół.mp4", "2026-12-25 13.06", 41.5, 9L, told62, shelf3);
        java.util.Map<String, Object> made3 = Json.obj(Json.parse(Made.get(r60, "g1")));
        ok("a film the gallery does not take is finished all the same: it can be watched, and it says why, not where the film before it is", name3.isEmpty() && made3 != null && Json.str(made3, "where").isEmpty() && Json.str(made3, "uri").isEmpty()
            && Json.str(made3, "refused").equals("Failed to build unique file") && Json.str(made3, "seconds").equals("41.5") && Json.str(made3, "at").equals("9"), Made.get(r60, "g1"));
        Shelf shelf4 = new Shelf(); shelf4.full = "write failed: ENOSPC (No space left on device)";
        String name4 = Made.publish(r60, "g1", "Rosół.mp4", "2026-12-25 13.07", 41.5, 10L, told62, shelf4);
        ok("a full phone is said in words, and asked once: another name makes no room", name4.isEmpty() && shelf4.asked.size() == 1 && Json.str(Json.obj(Json.parse(Made.get(r60, "g1"))), "refused").equals("the phone is full"), shelf4.asked + " " + Made.get(r60, "g1"));

        ok("removing the music deletes the track and its name", Films.musicRemove(root, "abc").equals("ok") && !mf.exists() && Films.musicName(root, "abc").isEmpty(), mf.exists());

        // ---------------------------------------------------------------- 0.27: his takes 1.25 times as fast (Speed)
        ok("his takes play at the desktop's speed, 1.25 (record.REC_SPEED)", Speed.SPEED == 1.25, Speed.SPEED);
        short[] sTone = sine(180, 8000, 4.0), quick = Speed.stretch(sTone, FS, 1.25);
        ok("a 4.0 s take played 1.25 times as fast lasts 3.2 s", quick.length == 153600, quick.length);
        ok("the voice keeps its pitch: a 180 Hz sTone is still 180 Hz", Math.abs(hz(quick, FS) - 180) < 1.0, hz(quick, FS));
        ok("the voice keeps its loudness (within 0.5 dB)", Math.abs(db(rms(quick, FS / 2, quick.length - FS / 2) / rms(sTone, FS / 2, sTone.length - FS / 2))) < 0.5,
            db(rms(quick, FS / 2, quick.length - FS / 2) / rms(sTone, FS / 2, sTone.length - FS / 2)));
        ok("the joins between windows make no clicks (no step bigger than the tone's own steepest by a quarter)", steepest(quick) <= 1.25 * steepest(sTone), steepest(quick) + " vs " + steepest(sTone));
        short[] sTwo = new short[FS * 3]; for (int i = 0; i < sTwo.length; i++) sTwo[i] = (short) Math.round(5000 * Math.sin(2 * Math.PI * 150 * i / FS) + 2500 * Math.sin(2 * Math.PI * 300 * i / FS));
        short[] sTwoQ = Speed.stretch(sTwo, FS, 1.25);
        ok("a voice with an overtone keeps its fundamental too (150 Hz)", Math.abs(hz(sTwoQ, FS) - 150) < 1.0, hz(sTwoQ, FS));
        ok("a sound shorter than one window is still shortened to its share", Speed.stretch(new short[1000], FS, 1.25).length == 800, "");
        ok("frame 24 of a camera section shows the take at 1.25 s, frame 48 at 2.5 s", Speed.sourceUs(24, 1.25) == 1_250_000 && Speed.sourceUs(48, 1.25) == 2_500_000, Speed.sourceUs(24, 1.25));
        File sd = new File(root, "speed"); sd.mkdirs();
        File sTake = new File(sd, "take2.wav"); Tighten.write(sTake, sTone, FS);
        long sTakeBytes = sTake.length();
        Cut.Part sp = new Cut.Part(); sp.kind = "middle"; sp.key = "s1"; sp.label = "1"; sp.take = "take2"; sp.wav = sTake; sp.samples = sTone.length; sp.frames = Cut.frames(sTone.length);
        Cut.Part card = new Cut.Part(); card.kind = Cover.KEY; card.key = Cover.KEY; card.label = "Cover"; card.wav = sTake; card.samples = 96000; card.frames = 48;
        List<Cut.Part> sps = new ArrayList<>(); sps.add(card); sps.add(sp);
        List<String> sSaid = Speed.apply(sps, Speed.SPEED);
        ok("a section points at fast-take2.wav beside the take, 3.2 s long, 77 frames, and the take itself is unchanged",
            sp.wav.getName().equals("fast-take2.wav") && sp.wav.getParentFile().equals(sd) && sp.samples == 153600 && Cut.wavSamples(sp.wav) == 153600 && sp.frames == 77 && sp.speed == 1.25 && sTake.length() == sTakeBytes,
            sp.wav + " " + sp.samples + " " + sp.frames);
        ok("the opening card is not sped up: 2.0 s stays 2.0 s", card.samples == 96000 && card.frames == 48 && card.speed == 1.0 && sSaid.size() == 1, card.samples);

        // ---------------------------------------------------------------- 0.69: the finished film's loudness (Loudness)
        short[] lv = talk(7000, 20, 2.0, 0.5, 3.0, 0.5, 2.0, 0.5);
        for (int i = FS; i < lv.length; i += FS) for (int k = 0; k < 480; k++) lv[i + k] = (short) (k % 48 < 24 ? 17500 : -17500); // short loud bursts, near the voice chain's ceiling
        double lWas = Music.lufs(lv, FS); short[] lKeep = lv.clone();
        StringBuilder lSaid = new StringBuilder(); short[] lOut = Loudness.level(lv, FS, lSaid);
        ok("a quiet film comes out at the desktop's -14 LUFS (within 0.2)", lWas < -16 && Math.abs(Music.lufs(lOut, FS) + 14) < 0.2, lWas + " -> " + Music.lufs(lOut, FS) + " " + lSaid);
        int lTop = 0; for (short s : lOut) lTop = Math.max(lTop, Math.abs(s));
        ok("and no sample passes -1.5 dBFS", lTop <= Math.ceil(32768 * Math.pow(10, -1.5 / 20)), lTop);
        ok("its sound stays as long as it was and in step with the picture", lOut.length == lv.length && java.util.Arrays.equals(lv, lKeep), lOut.length);
        short[] lSoft = sine(400, 3000, 3.0), lUp = new short[lSoft.length]; Loudness.limit(lSoft, lUp, 2.0, 27571, FS);
        boolean lSame = true; for (int i = 0; i < lUp.length; i++) lSame &= lUp[i] == 2 * lSoft[i];
        ok("where nothing is too loud every sample is only the gain times itself, not moved", lSame, "");
        short[] lHot = sine(400, 16000, 2.0), lLim = new short[lHot.length]; Loudness.limit(lHot, lLim, 3.0, 27571, FS);
        double[] lRef = new double[lHot.length]; Limiter lOld = new Limiter(27571, 384, FS); double lOff = 0;
        for (int i = 0; i < lHot.length + 384; i++) { double lv1 = lOld.process(i < lHot.length ? lHot[i] * 3.0 : 0); if (i >= 384) lRef[i - 384] = lv1; }
        for (int i = 0; i < lRef.length; i++) lOff = Math.max(lOff, Math.abs(lRef[i] - lLim[i]));
        ok("the fast limiter gives what the voice's limiter gives", lOff < 1.0, lOff);
        short[] lLoud = sine(1000, 25000, 3.0);
        ok("a film louder than -14 LUFS comes down to it", Music.lufs(lLoud, FS) > -10 && Math.abs(Music.lufs(Loudness.level(lLoud, FS, new StringBuilder()), FS) + 14) < 0.2, Music.lufs(lLoud, FS));
        short[] lFaint = sine(1000, 60, 3.0); double lF = Music.lufs(lFaint, FS);
        ok("a film with hardly any sound is raised by 15 dB, not more", Math.abs(Music.lufs(Loudness.level(lFaint, FS, new StringBuilder()), FS) - lF - 15) < 0.3, lF);
        short[] lNone = new short[FS]; ok("a silent film stays silent", Loudness.level(lNone, FS, new StringBuilder()) == lNone, "");
        File lDir = new File(root, "loud"); lDir.mkdirs(); List<Cut.Part> lParts = new ArrayList<>();
        for (int i = 0; i < 2; i++) { Cut.Part lq = new Cut.Part(); lq.wav = new File(lDir, "a" + i + ".wav"); short[] s = sine(300 + 100 * i, 4000, 2.0); Tighten.write(lq.wav, s, FS); lq.samples = s.length; lParts.add(lq); }
        Cut.Part lOne = Loudness.finish(lParts, new File(lDir, "loud.wav"), new StringBuilder());
        ok("the film's sections become one levelled sound, as long as all of them", lOne.samples == 4 * FS && Cut.wavSamples(lOne.wav) == 4 * FS && Math.abs(Music.lufs(Tighten.read(lOne.wav), FS) + 14) < 0.2, lOne.samples);
        if (a.length > 0) { Tighten.write(new File(a[0]), lOut, FS); System.out.println("written " + a[0] + ": " + lSaid); }

        // ---------------------------------------------------------------- 0.70: the room out from under his words (Clean)
        File nDir = new File(root, "films/f70/s1"); nDir.mkdirs();
        ok("a section without a take has nothing to clean", Clean.state(root, "f70", "s1").equals("no take"), Clean.state(root, "f70", "s1"));
        short[] nTalk = talk(5000, 40, 1.0, 1.0, 1.0, 1.0, 1.0); File nWav = new File(nDir, "take1.wav"), nRaw = new File(nDir, "take1.raw.wav");
        Tighten.write(nWav, nTalk, FS);
        ok("nor has a take whose microphone sound is not there", Clean.state(root, "f70", "s1").equals("no take"), "");
        Tighten.write(nRaw, nTalk, FS); long nTake = nWav.length();
        ok("a take that was never cleaned is needed", Clean.state(root, "f70", "s1").equals("needed"), Clean.state(root, "f70", "s1"));
        short[] nNoRoom = talk(5000, 0, 1.0, 1.0, 1.0, 1.0, 1.0); byte[] nB = new byte[nNoRoom.length * 2];
        for (int i = 0; i < nNoRoom.length; i++) { nB[2 * i] = (byte) nNoRoom[i]; nB[2 * i + 1] = (byte) (nNoRoom[i] >> 8); }
        int nHalf = 240000; byte[] n1 = java.util.Arrays.copyOf(nB, nHalf), n2 = java.util.Arrays.copyOfRange(nB, nHalf, nB.length);
        Clean.put(root, "f70", "s1", "take1", 0, n1);
        ok("a sound with a piece missing is refused", Clean.put(root, "f70", "s1", "take1", nHalf + 2, n2).startsWith("error:") && Clean.done(root, "f70", "s1", "take1").startsWith("error:") && Clean.state(root, "f70", "s1").equals("needed"), "");
        ok("a sound for another take than the picked one is refused", Clean.put(root, "f70", "s1", "take2", 0, n1).startsWith("error:"), "");
        String nSaid = Clean.put(root, "f70", "s1", "take1", 0, n1) + Clean.put(root, "f70", "s1", "take1", nHalf, n2) + Clean.done(root, "f70", "s1", "take1");
        ok("all pieces in order make the take current", nSaid.equals("okokok") && Clean.state(root, "f70", "s1").equals("current"), nSaid);
        List<Cut.Part> nParts = Cut.plan(root, "f70", new String[] { "middle" }, new String[] { "s1" }, new String[] { "1" }, new String[] { "x" });
        List<String> nNotes = new ArrayList<>(); Clean.apply(nParts, nNotes); Cut.Part nP = nParts.get(0);
        ok("the film plays the cleaned voice, as long as the take, and the take is unchanged",
            nP.wav.getName().equals("clean-take1.wav") && nP.heard.equals(nWav) && Cut.wavSamples(nP.wav) == nTalk.length && nWav.length() == nTake && nNotes.isEmpty(), nP.wav + " " + nNotes);
        short[] nOut = Tighten.read(nP.wav);
        ok("from its first word it is as loud as at its end: the chain has heard it before", Math.abs(db(rms(nOut, FS / 4, FS * 3 / 4) / rms(nOut, FS * 17 / 4, FS * 19 / 4))) < 1.5, db(rms(nOut, FS / 4, FS * 3 / 4) / rms(nOut, FS * 17 / 4, FS * 19 / 4)));
        List<Cut.Part> nPlain = Cut.plan(root, "f70", new String[] { "middle" }, new String[] { "s1" }, new String[] { "1" }, new String[] { "x" });
        Tighten.apply(nPlain); Tighten.apply(nParts);
        ok("its pauses are cut where the take as recorded has them", nP.samples == nPlain.get(0).samples && nP.cuts.size() == nPlain.get(0).cuts.size() && nP.cuts.size() >= 2, nP.samples + " " + nPlain.get(0).samples + " " + nP.cuts.size());
        ok("a cleaned take stays in the list as one take", Takes.numbers(nDir).size() == 1, Takes.numbers(nDir));
        nWav.setLastModified(System.currentTimeMillis() + 5000);
        ok("a take newer than its cleaned copy is cleaned again", Clean.state(root, "f70", "s1").equals("needed"), "");

        // ---------------------------------------------------------------- 0.71: a bit of space around his voice (Space)
        short[] rClick = new short[FS]; rClick[0] = 30000; float[] rRoom = Space.room(rClick, FS);
        int rFirst = 0; while (rFirst < FS && Math.abs(rRoom[rFirst]) < 1) rFirst++;
        ok("the room answers 12 ms after his voice, not on top of it", Math.abs(rFirst / (double) FS - 0.012) < 0.001, rFirst / (double) FS);
        double rA = db(rms(rRoom, (int) (0.05 * FS), (int) (0.10 * FS))), rB = db(rms(rRoom, (int) (0.20 * FS), (int) (0.25 * FS)));
        ok("it dies away as a room of 0.35 s does (60 dB in that time, within a fifth)", Math.abs((rA - rB) / 0.15 * 0.35 - 60) < 12, (rA - rB) / 0.15 * 0.35);
        ok("and is gone after half a second (under half a step of the 16-bit file, so written as silence)", rms(rRoom, FS / 2, FS) < 0.5 / 3, rms(rRoom, FS / 2, FS));
        short[] rDry = talk(5000, 0, 1.0, 1.0, 1.0, 1.0), rWet = rDry.clone(); Space.add(rWet, FS);
        short[] rOnly = new short[rDry.length]; for (int i = 0; i < rOnly.length; i++) rOnly[i] = (short) (rWet[i] - rDry[i]);
        ok("the room is 20 dB under his voice, which stays as it was", Math.abs(db(rms(rOnly, 0, rOnly.length) / rms(rDry, 0, rDry.length)) + 20) < 0.2, db(rms(rOnly, 0, rOnly.length) / rms(rDry, 0, rDry.length)));
        ok("no low hum and no splash of an s in the room (60 Hz and 12 kHz at least 10 dB weaker than 1 kHz)",
            db(rms(Space.room(sine(1000, 5000, 1), FS), FS / 2, FS) / Math.max(rms(Space.room(sine(60, 5000, 1), FS), FS / 2, FS), rms(Space.room(sine(12000, 5000, 1), FS), FS / 2, FS))) > 10, "");
        short[] rNone = new short[FS]; Space.add(rNone, FS); ok("silence stays silent", rms(rNone, 0, FS) == 0, "");
        File rDir = new File(root, "room"); rDir.mkdirs(); List<Cut.Part> rParts = new ArrayList<>();
        for (int i = 0; i < 2; i++) { Cut.Part rq = new Cut.Part(); rq.wav = new File(rDir, "a" + i + ".wav"); short[] s = i == 0 ? sine(500, 6000, 1.0) : new short[FS]; Tighten.write(rq.wav, s, FS); rq.samples = s.length; rParts.add(rq); }
        Cut.Part rOne = Space.around(rParts, new File(rDir, "room.wav")); short[] rAll = Tighten.read(rOne.wav);
        ok("the film stays as long, and a part's last word rings into the next part", rOne.samples == 2 * FS && rms(rAll, FS + 480, FS + 4800) > 5 && rms(rAll, FS * 3 / 2, 2 * FS) < 1, rms(rAll, FS + 480, FS + 4800));

        System.out.println("MixT: " + pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
