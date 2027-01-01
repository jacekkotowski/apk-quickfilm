package pl.quickfilm;

import java.io.File;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.util.Random;

/** PC tests for step 2 (record): the voice chain at 48 kHz, the second gate, the prompter's follow, WAV files, takes.
 *  Synthetic signals only. Each test's name is a sentence that must be true. */
public class RecT {
    static int pass = 0, fail = 0;
    static void ok(String sentence, boolean cond, Object detail) {
        if (cond) pass++; else { fail++; System.out.println("FAIL " + sentence + " -> " + detail); }
    }
    static final int FS = 48000;
    static final double FULL = 32767;

    static double db(double ratio) { return 20 * Math.log10(ratio); }
    static double rms(double[] a, int from, int to) { double s = 0; for (int i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); }
    static double rms(short[] a, int from, int to) { double s = 0; for (int i = from; i < to; i++) s += (double) a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); }
    static double[] sine(int fs, double hz, double amp, int n) { double[] o = new double[n]; for (int i = 0; i < n; i++) o[i] = amp * Math.sin(2 * Math.PI * hz * i / fs); return o; }

    /** Gain in dB of a biquad at hz, measured on a sine after it settles. */
    static double gainAt(Biquad f, int fs, double hz) {
        double[] s = sine(fs, hz, 1000, fs * 2), y = new double[s.length];
        for (int i = 0; i < s.length; i++) y[i] = f.process(s[i]);
        return db(rms(y, fs, 2 * fs) / rms(s, fs, 2 * fs));
    }

    /** A voiced, speech-like sound: 140 Hz with harmonics to 3.5 kHz, syllables at 4 per second. */
    static double speech(int i, int fs, double amp) {
        double t = (double) i / fs, v = 0;
        for (int h = 1; h * 140 < 3500; h++) v += Math.sin(2 * Math.PI * 140 * h * t) / h;
        double syl = 0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t);
        return amp * v * syl * 0.6;
    }

    /** Runs a whole signal through a fresh film chain; returns the output and the voice flag per frame. */
    static short[] chain(double[] in, boolean[] voiceOut, VoiceChain c) {
        int n = VoiceChain.FRAME, frames = in.length / n;
        short[] out = new short[frames * n], f = new short[n];
        for (int k = 0; k < frames; k++) {
            for (int i = 0; i < n; i++) f[i] = (short) Math.max(-32768, Math.min(32767, Math.round(in[k * n + i])));
            boolean v = c.process(f);
            if (voiceOut != null) voiceOut[k] = v;
            System.arraycopy(f, 0, out, k * n, n);
        }
        return out;
    }

    static void writeWav(File f, int samples) throws Exception {
        byte[] b = new byte[44 + samples * 2]; System.arraycopy(Wav.header(FS, samples), 0, b, 0, 44); Files.write(f.toPath(), b);
    }

    public static void main(String[] a) throws Exception {
        // ---- 0.74: the microphone by name ----
        ok("a USB microphone is called by its own name", Mics.name(Mics.USB_DEVICE, "USB-Audio - Saramonic Blink").equals("Saramonic Blink (USB)") && Mics.name(Mics.USB_HEADSET, "USB Audio Device").equals("USB Audio Device"), Mics.name(Mics.USB_DEVICE, "USB-Audio - Saramonic Blink"));
        ok("one without a name by its plug, the phone's own as such", Mics.name(Mics.USB_DEVICE, null).equals("USB") && Mics.name(Mics.WIRED, "Pixel 8").equals("headset") && Mics.name(Mics.OWN, "Pixel 8").equals("the phone's own"), Mics.name(Mics.USB_DEVICE, ""));
        ok("of the phone's own, Bluetooth and USB, USB is the one Android takes", Mics.outside(new int[] { Mics.OWN, Mics.BLE, Mics.USB_DEVICE }) == 2 && Mics.outside(new int[] { Mics.OWN, 18 }) == -1 && Mics.outside(new int[0]) == -1, Mics.outside(new int[] { Mics.OWN, Mics.BLE, Mics.USB_DEVICE }));
        // ---- the FFT at 48 kHz ----
        {
            Denoiser d = new Denoiser(FS, VoiceChain.FRAME, null);
            ok("The denoiser's window at 48 kHz is 1536 points, 32 ms, with bands 31.25 Hz wide as at 8 kHz", d.N == 1536 && d.BINS == 769, d.N);
            Random r = new Random(1);
            int n = 1536; double[] re = new double[n], im = new double[n], r0 = new double[n], i0 = new double[n];
            for (int i = 0; i < n; i++) { re[i] = r0[i] = r.nextGaussian(); im[i] = i0[i] = r.nextGaussian(); }
            d.fft(re, im, false);
            double worst = 0;
            for (int k = 0; k < n; k += 37) {
                double sr = 0, si = 0;
                for (int j = 0; j < n; j++) { double an = -2 * Math.PI * (long) k * j / n; sr += r0[j] * Math.cos(an) - i0[j] * Math.sin(an); si += r0[j] * Math.sin(an) + i0[j] * Math.cos(an); }
                worst = Math.max(worst, Math.hypot(sr - re[k], si - im[k]));
            }
            ok("The FFT of 1536 points matches a plain DFT", worst < 1e-8, worst);
            d.fft(re, im, true);
            double back = 0; for (int i = 0; i < n; i++) back = Math.max(back, Math.hypot(re[i] - r0[i], im[i] - i0[i]));
            ok("The inverse FFT of 1536 points gives the signal back", back < 1e-10, back);
            double[] p2 = new double[256], q2 = new double[256]; p2[3] = 1;
            d.fft(p2, q2, false);
            ok("The FFT still takes powers of two (8 kHz size, 256 points)", Math.abs(Math.hypot(p2[5], q2[5]) - 1) < 1e-12, p2[5]);
        }

        // ---- filters ----
        ok("The low cut at 80 Hz takes 40 Hz down by more than 11 dB", gainAt(Biquad.highPass(FS, 80), FS, 40) < -11, gainAt(Biquad.highPass(FS, 80), FS, 40));
        ok("The low cut at 80 Hz leaves 1 kHz within 0.1 dB", Math.abs(gainAt(Biquad.highPass(FS, 80), FS, 1000)) < 0.1, gainAt(Biquad.highPass(FS, 80), FS, 1000));
        double w110 = gainAt(Biquad.peak(FS, 110, 0.7, 2.5), FS, 110), w3k = gainAt(Biquad.peak(FS, 110, 0.7, 2.5), FS, 3000);
        ok("The warmth adds 2.5 dB at 110 Hz", Math.abs(w110 - 2.5) < 0.05, w110);
        ok("The warmth leaves 3 kHz within 0.1 dB", Math.abs(w3k) < 0.1, w3k);
        double hp8 = gainAt(Biquad.highPass(8000, 180), 8000, 120), hp48 = gainAt(Biquad.highPass(FS, 180), FS, 120);
        ok("A filter keeps its corner frequency at 48 kHz as at 8 kHz (within 0.1 dB an octave below... at 120 Hz)", Math.abs(hp8 - hp48) < 0.1, hp8 + " vs " + hp48);

        // ---- the denoiser at 48 kHz ----
        {
            Denoiser d = new Denoiser(FS, VoiceChain.FRAME, null); d.reduce = false;
            Random r = new Random(2); int n = FS; double[] s = new double[n], x = new double[n];
            for (int i = 0; i < n; i++) s[i] = x[i] = r.nextGaussian() * 1000;
            for (int k = 0; k < n; k += 960) { double[] f = java.util.Arrays.copyOfRange(x, k, k + 960); d.process(f, 960); System.arraycopy(f, 0, x, k, 960); }
            double worst = 0; for (int i = 4000; i < n; i++) worst = Math.max(worst, Math.abs(x[i] - s[i - 2304]));
            ok("With reduction off the denoiser gives the sound back exactly, 48 ms (1.5 windows) late", worst < 1e-6, worst);
        }
        {
            Denoiser d = new Denoiser(FS, VoiceChain.FRAME, null);
            Random r = new Random(3); int n = 6 * FS; double[] s = new double[n], x = new double[n];
            for (int i = 0; i < n; i++) s[i] = x[i] = r.nextGaussian() * 30 + (i > 4 * FS && i < 5 * FS ? speech(i, FS, 3000) : 0);
            for (int k = 0; k + 960 <= n; k += 960) { double[] f = java.util.Arrays.copyOfRange(x, k, k + 960); d.process(f, 960); System.arraycopy(f, 0, x, k, 960); }
            double noiseCut = db(rms(x, 3 * FS, 4 * FS) / rms(s, 3 * FS, 4 * FS));
            double voiceKept = db(rms(x, (int) (4.2 * FS) + 2304, 5 * FS + 2304 - 4800) / rms(s, (int) (4.2 * FS), 5 * FS - 4800));
            ok("At 48 kHz the denoiser lowers steady noise by more than 10 dB", noiseCut < -10, noiseCut);
            ok("At 48 kHz the denoiser keeps a voice 40 dB over the noise within 1 dB", Math.abs(voiceKept) < 1, voiceKept);
        }

        // ---- the limiter ----
        {
            Limiter l = new Limiter(18000, 64 * FS / 8000, FS); double pk = 0;
            for (int i = 0; i < FS; i++) pk = Math.max(pk, Math.abs(l.process((i / 4800) % 2 == 0 ? 60000 * Math.sin(i * 0.05) : 100 * Math.sin(i * 0.05))));
            ok("The limiter never lets a sample past its ceiling", pk <= 18000, pk);
        }

        // ---- the second gate ----
        {
            SecondGate g = new SecondGate(FS); Random r = new Random(4);
            int n = 24 * FS; double[] in = new double[n], out = new double[n];
            for (int i = 0; i < n; i++) in[i] = (i / FS) % 2 == 0 ? 5000 * Math.sin(2 * Math.PI * 300 * i / FS) : 150 * r.nextGaussian();
            for (int i = 0; i < n; i++) out[i] = g.process(in[i]);
            double room = db(rms(out, 21 * FS + FS / 2, 22 * FS) / rms(in, 21 * FS + FS / 2, 22 * FS));
            double voice = db(rms(out, 22 * FS + FS / 10, 23 * FS) / rms(in, 22 * FS + FS / 10, 23 * FS));
            ok("The second gate lowers the room between words by at least 20 dB", room < -20, room);
            ok("The second gate leaves the voice within 0.5 dB", Math.abs(voice) < 0.5, voice);
            double line = g.roomDb + 0.35 * (g.voiceDb - g.roomDb);
            ok("The second gate's line is 35% of the way from the room to the voice", Math.abs(g.threshold - line) < 1e-9 && g.voiceDb - g.roomDb > 12, g.threshold + " room " + g.roomDb + " voice " + g.voiceDb);
            ok("The second gate never cuts deeper than agate's range, -24.3 dB", room > -24.4, room);
        }
        {
            SecondGate g = new SecondGate(FS); Random r = new Random(5);
            int n = 10 * FS; double[] in = new double[n], out = new double[n];
            for (int i = 0; i < n; i++) in[i] = (i / FS) % 2 == 0 ? 1000 * Math.sin(2 * Math.PI * 300 * i / FS) : 400 * r.nextGaussian();
            double worst = 0; for (int i = 0; i < n; i++) { out[i] = g.process(in[i]); if (i > FS) worst = Math.max(worst, Math.abs(out[i] - in[i])); }
            ok("The second gate stays open when the room and the voice are under 12 dB apart", worst == 0 && Double.isNaN(g.threshold), worst);
        }
        ok("The second gate's knee joins the open and the closed lines smoothly", SecondGate.gainDb(3.02) == 0 && Math.abs(SecondGate.gainDb(-3.0103) - 8 * -3.0103) < 1e-3 && SecondGate.gainDb(0) < 0 && SecondGate.gainDb(0) > 8 * -3.0103, SecondGate.gainDb(0));

        // ---- the whole chain at 48 kHz ----
        {
            Random r = new Random(6); int n = 12 * FS; double[] in = new double[n];
            for (int i = 0; i < n; i++) in[i] = 20 * r.nextGaussian() + (i >= 4 * FS && i < 10 * FS ? speech(i, FS, 400) : 0);
            boolean[] v = new boolean[n / 960]; VoiceChain c = VoiceChain.forFilm();
            short[] out = chain(in, v, c);
            int quietYes = 0, speechYes = 0, speechFrames = 0;
            for (int k = 0; k < v.length; k++) {
                double t = k * 0.02;
                if (t > 1 && t < 4) quietYes += v[k] ? 1 : 0;
                if (t > 4.5 && t < 10) { speechFrames++; speechYes += v[k] ? 1 : 0; }
            }
            ok("At 48 kHz voice detection says no in a quiet room", quietYes == 0, quietYes);
            ok("At 48 kHz voice detection says yes on speech for at least 95% of it", speechYes >= 0.95 * speechFrames, speechYes + "/" + speechFrames);
            int pk = 0; for (short s : out) pk = Math.max(pk, Math.abs((int) s));
            ok("The chain never goes past its 18000 ceiling", pk <= 18000, pk);
            double gainVoice = db(rms(out, 8 * FS, 10 * FS) / rms(in, 8 * FS, 10 * FS));
            ok("The chain brings a quiet voice (peaks near -35 dBFS) up by more than 15 dB", gainVoice > 15, gainVoice);
            double pause = db(rms(out, 11 * FS, 12 * FS) / Math.max(1, rms(out, 8 * FS, 10 * FS)));
            ok("After the chain the room between words is more than 40 dB under the voice", pause < -40, pause);
        }
        // 0.61: a take begins 2 s after the microphone, the "1" of the count; he speaks from 1.2 s into it.
        for (int room : new int[] { 18, 58, 184 }) {   // about -65, -55 and -45 dBFS
            String[] start = { "at once", "after 0.3 s of digital silence", "after a click and digital silence", "after 0.2 s of digital silence and a fade-in of 0.5 s" };
            double[][] lv = new double[start.length][];
            for (int how = 0; how < start.length; how++) {
                Random r = new Random(9); int n = 10 * FS; double[] in = new double[n];
                for (int i = 0; i < n; i++) {
                    double t = i / (double) FS, open = how == 0 ? 1 : how == 3 ? Math.max(0, Math.min(1, (t - 0.2) / 0.5)) : t < 0.3 ? 0 : 1;
                    in[i] = room * open * r.nextGaussian() + (how == 2 && t < 0.02 ? 9000 : 0) + (t >= 3.2 && t < 9 ? speech(i, FS, 3000) : 0);
                }
                VoiceChain c = VoiceChain.forFilm(); short[] out = new short[n], f = new short[960];
                for (int k = 0; k < n / 960; k++) {
                    for (int i = 0; i < 960; i++) f[i] = (short) Math.max(-32768, Math.min(32767, Math.round(in[k * 960 + i])));
                    if (k * 960 >= 2 * FS) c.begin(); else c = c.next(f);
                    c.process(f); System.arraycopy(f, 0, out, k * 960, 960);
                }
                lv[how] = Tighten.levels(java.util.Arrays.copyOfRange(out, 2 * FS, n), FS);
            }
            for (int how = 0; how < start.length; how++) {
                double loud = -200; for (int w = 0; w < 20; w++) loud = Math.max(loud, lv[how][w]);
                double voice = Tighten.percentile(lv[how], 90);
                ok("A microphone that gives sound " + start[how] + ": the take's first second is more than 20 dB under the voice, room " + room, loud < voice - 20, loud + " " + voice);
                double[] e = Tighten.ends(lv[how], 8);
                ok("... and the silence before his first word is found and cut to 0.2 s, room " + room, e != null && Math.abs(e[0] - 1.0) < 0.11, e == null ? "nothing cut" : e[0]);
            }
        }
        {
            VoiceChain c = VoiceChain.forFilm(); short[] f = new short[960]; int k = 0;
            for (; k < 100; k++) { f[7] = 2; f[8] = -2; c.process(f); }
            ok("Samples of 2 are still digital silence: the chain waits, and gives none of it on", !c.listening() && f[7] == 0 && f[8] == 0, "");
            for (k = 0; k < 100 && !c.listening(); k++) { f[7] = 3; c.process(f); }
            ok("The chain works from 0.5 s after the first sound", k == 25, k);
            short[] zero = new short[960];
            ok("Digital silence before a take begins the chain again", c.next(zero) != c && !c.next(zero).listening(), "");
            f[7] = 3; ok("Sound never does", c.next(f) == c, "");
            c = VoiceChain.forFilm(); c.begin(); ok("The chain works from a take's first moment, whatever the microphone gave before", c.listening(), "");
        }
        {   // a phone that gives zeros in a quiet room: the first sound it gives is his first word, 1.2 s into the take
            int n = 6 * FS; short[] f = new short[960], out = new short[n]; VoiceChain c = VoiceChain.forFilm();
            for (int k = 0; k < n / 960; k++) {
                for (int i = 0; i < 960; i++) f[i] = k * 960 >= 3.2 * FS ? (short) Math.round(speech(k * 960 + i, FS, 3000)) : 0;
                if (k * 960 >= 2 * FS) c.begin(); else c = c.next(f);
                c.process(f); System.arraycopy(f, 0, out, k * 960, 960);
            }
            double word = db(rms(out, (int) (3.2 * FS), (int) (3.45 * FS)) / FULL), later = db(rms(out, (int) (4.2 * FS), (int) (4.45 * FS)) / FULL);
            ok("Of a voice after digital silence the first quarter of a second is there, as loud as later", word > later - 6, word + " " + later);
        }
        {
            VoiceChain c = VoiceChain.forFilm(); short[] f = new short[960];
            ok("The prompter's level is no reading until 400 ms have been heard", c.momentaryDb == -120, c.momentaryDb);
            double last = 0;
            for (int k = 0; k < 50; k++) { for (int i = 0; i < 960; i++) f[i] = (short) Math.round(16384 * Math.sin(2 * Math.PI * 1000 * (k * 960 + i) / FS)); c.process(f); last = c.momentaryDb; }
            ok("The prompter's level of a half-scale 1 kHz sine reads -9 dBFS", Math.abs(last - (-9.03)) < 0.1, last);
        }

        // ---- the prompter follows the voice (desktop booth numbers) ----
        {
            PromptFollow p = new PromptFollow();
            ok("The prompter moves before there is a reading", p.update(-120, 0), "");
            ok("The prompter moves while it cannot yet tell the room from a voice", p.update(-60, 0.1) && p.update(-55, 0.2), "");
            ok("The prompter moves at 12 dB above the room", p.update(-48, 0.3), "");
            ok("The prompter keeps moving 0.8 s after the voice", p.update(-60, 1.1), "");
            ok("The prompter stops just over 0.8 s after the voice", !p.update(-60, 1.11), "");
            ok("The prompter does not move on a level 11.9 dB above the room", !p.update(-48.1, 1.5), "");
            ok("The prompter learns the room as the quietest level heard", p.room == -60 && p.knowsRoom(), p.room);
            ok("A level of -100 or lower counts as no reading and moves the words", p.update(-100, 5), "");
            ok("The prompter's numbers are the desktop's: 12 dB, 0.8 s", PromptFollow.SPEAKING_ABOVE_ROOM_DB == 12.0 && PromptFollow.KEEP_MOVING_SECONDS == 0.8, "");
        }

        // ---- WAV ----
        File tmp = Files.createTempDirectory("qfrec").toFile();
        {
            File w = new File(tmp, "a.wav");
            try (Wav o = new Wav(w, FS)) { short[] s = {1, -2, 300, -32768, 32767}; o.write(s, 0, 5); o.write(s, 2, 2); }
            byte[] b = Files.readAllBytes(w.toPath());
            ok("A WAV file is the 44-byte header and 2 bytes per sample", b.length == 44 + 14, b.length);
            ok("A WAV header says RIFF, WAVE, 48000 Hz, mono, 16 bit", new String(b, 0, 4, "US-ASCII").equals("RIFF") && new String(b, 8, 4, "US-ASCII").equals("WAVE")
                && (b[24] & 255 | (b[25] & 255) << 8 | (b[26] & 255) << 16) == 48000 && b[22] == 1 && b[34] == 16, "");
            ok("A WAV header's sizes are filled in on close", (b[40] & 255) == 14 && (b[4] & 255) == 50, (b[40] & 255) + " " + (b[4] & 255));
            ok("WAV samples are little-endian", b[44 + 6] == (byte) 0x00 && b[44 + 7] == (byte) 0x80, b[50]);
        }

        // ---- takes ----
        {
            File root = new File(tmp, "files");
            ok("The first take of a section is take1", Takes.reserve(root, "f1", "intro").equals("take1"), "");
            ok("No take is listed before a file exists", Takes.list(root, "f1", "intro").equals("{\"pick\":\"\",\"takes\":[]}"), Takes.list(root, "f1", "intro"));
            File d = Takes.dir(root, "f1", "intro");
            Films.write(new File(d, "take1.wav"), "x"); Films.write(new File(d, "take1.json"), Takes.info("front", 12.345, 296, "2026-12-07T10:00:00Z", null));
            ok("The second take is take2 and the first is kept", Takes.reserve(root, "f1", "intro").equals("take2") && new File(d, "take1.wav").isFile(), "");
            Films.write(new File(d, "take2.wav"), "y"); Films.write(new File(d, "take2.raw.wav"), "y");
            ok("Without a choice the newest take is used", Takes.picked(d).equals("take2"), Takes.picked(d));
            ok("Choosing take1 is remembered", Takes.pick(root, "f1", "intro", "take1").equals("ok") && Takes.picked(d).equals("take1"), Takes.picked(d));
            ok("A take that does not exist cannot be chosen", Takes.pick(root, "f1", "intro", "take9").startsWith("error:"), "");
            String l = Takes.list(root, "f1", "intro");
            ok("The list shows the takes newest first with their files and info", l.equals("{\"pick\":\"take1\",\"takes\":[{\"name\":\"take2\",\"files\":[\"take2.raw.wav\",\"take2.wav\"],\"info\":null},"
                + "{\"name\":\"take1\",\"files\":[\"take1.json\",\"take1.wav\"],\"info\":{\"camera\":\"front\",\"seconds\":12.35,\"videoFrames\":296,\"sampleRate\":48000,\"started\":\"2026-12-07T10:00:00Z\"}}]}"), l);
            new File(d, "take2.wav").delete(); new File(d, "take2.raw.wav").delete();
            ok("A removed take's number is never used again", Takes.reserve(root, "f1", "intro").equals("take3"), "");
            ok("Takes of another section are in their own folder", Takes.reserve(root, "f1", "s2k9").equals("take1"), "");
            ok("A section key with a slash is refused", Takes.reserve(root, "f1", "../x").startsWith("error:"), "");
            ok("A page may read a take's file", Takes.resolve(root, "f1/intro/take1.wav") != null && Takes.resolve(root, "f1/intro/take1.wav").getPath().endsWith("films/f1/intro/take1.wav"), "");
            ok("A page may not read pick.txt or leave the folder", Takes.resolve(root, "f1/intro/pick.txt") == null && Takes.resolve(root, "f1/../take1.wav") == null && Takes.resolve(root, "f1/intro/x/take1.wav") == null, "");
            ok("Only takeN.wav, .raw.wav, .mp4 and .json are a take's files", "take12".equals(Takes.takeOf("take12.raw.wav")) && Takes.takeOf("take.wav") == null && Takes.takeOf("take1.wav.part") == null && Takes.takeOf("take1.mp3") == null, "");
            ok("A note in a take's info cannot break its JSON", Takes.info("none", 1, 0, "t", "a \"b\"\n\\c").endsWith("\"note\":\"a 'b' /c\"}"), Takes.info("none", 1, 0, "t", "a \"b\"\n\\c"));
        }

        // ---- the camera's clock (0.4: front camera said "unknown" but stamped frames on the boot clock; no sound reached the MP4) ----
        {
            long mono = 5_000_000_000_000L, boot = mono + 3_600_000_000_000L; // the phone slept an hour since start
            ok("A frame stamped 40 ms ago on the boot clock is read as the boot clock", Takes.frameClockIsBoot(boot - 40_000_000L, mono, boot), "");
            ok("A frame stamped 40 ms ago on the uptime clock is read as the uptime clock", !Takes.frameClockIsBoot(mono - 40_000_000L, mono, boot), "");
        }

        // ---- step 3: the cut ----
        {
            File root = Files.createTempDirectory("qfcut").toFile();
            String[] kinds = { "intro", "middle", "outro" }, keys = { "intro", "s1", "outro" }, labels = { "Intro", "Section 1", "Outro" }, texts = { "a", "b c", "d" };
            File di = Takes.dir(root, "f", "intro"), ds = Takes.dir(root, "f", "s1"), dout = Takes.dir(root, "f", "outro");
            di.mkdirs(); ds.mkdirs(); dout.mkdirs();
            writeWav(new File(di, "take1.wav"), 48000 * 3); Files.write(new File(di, "take1.mp4").toPath(), new byte[] { 1 });
            writeWav(new File(ds, "take1.wav"), 48000); writeWav(new File(ds, "take2.wav"), 24010);
            String err = "";
            try { Cut.plan(root, "f", kinds, keys, labels, texts); } catch (IllegalArgumentException e) { err = e.getMessage(); }
            ok("A film with a section not recorded is not made, and the message names that section", err.equals("Outro has no take yet. Record it first."), err);
            writeWav(new File(dout, "take1.wav"), 48000 * 2);
            java.util.List<Cut.Part> c = Cut.plan(root, "f", kinds, keys, labels, texts);
            ok("Each section uses its chosen take, the newest when none is chosen", c.get(1).take.equals("take2") && c.get(0).take.equals("take1"), c.get(1).take);
            ok("A section with a camera take has its picture; a voice take has none", c.get(0).mp4 != null && c.get(1).mp4 == null, "");
            ok("A section lasts as long as its voice: 3 s is 72 frames at 24 fps", c.get(0).frames == 72 && c.get(0).samples == 144000, c.get(0).frames);
            ok("Half a second and a bit is 12 frames (rounded to the nearest)", c.get(1).frames == 12, c.get(1).frames);
            ok("The film's frames are the sum of its sections'", Cut.totalFrames(c) == 72 + 12 + 48, Cut.totalFrames(c));
            ok("Frame 24 is shown at 1 s", Cut.frameUs(24) == 1_000_000L, "");
            float[] mid = Cut.sourceUv(0.5f, 0.5f, 1920, 1080, 270);
            ok("The centre of the film is the centre of the camera's picture", Math.abs(mid[0] - 0.5) < 1e-6 && Math.abs(mid[1] - 0.5) < 1e-6, mid[0] + "," + mid[1]);
            float[] tl = Cut.sourceUv(0f, 1f, 1920, 1080, 90);
            ok("Turned 90 degrees clockwise, the film's top left is the camera picture's bottom left", Math.abs(tl[0]) < 1e-6 && Math.abs(tl[1]) < 1e-6, tl[0] + "," + tl[1]);
            float[] tl270 = Cut.sourceUv(0f, 1f, 1920, 1080, 270);
            ok("Turned 270 degrees, the film's top left is the camera picture's top right", Math.abs(tl270[0] - 1) < 1e-6 && Math.abs(tl270[1] - 1) < 1e-6, tl270[0] + "," + tl270[1]);
            float[] edge = Cut.sourceUv(0f, 0.5f, 1080, 1080, 0);
            ok("A square picture is cut at its sides to 9:16, not stretched", Math.abs(edge[0] - (0.5 - 0.5 * 9 / 16.0)) < 1e-6, edge[0]);
        }

        System.out.println("RecT: " + pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
