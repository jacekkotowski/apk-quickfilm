package pl.quickfilm;

/**
 * The music bed under the voice, with the desktop's numbers (ai-film-lab-v2 film/ffilm/audio.py, spec.py):
 *  - the track's loudness measured (EBU R128 integrated, K-weighted, gated) and brought to the voice's own loudness
 *    (the desktop brings both to -20 LUFS), at most +30 / -20 dB (MUSIC_MAX_LIFT_DB, MUSIC_MAX_CUT_DB);
 *  - its own quiet head and tail cut off: windows more than 18 dB under its loudness (MUSIC_ENDS_BELOW_DB);
 *  - repeated with a 5 s crossfade when the film is longer (MUSIC_CROSSFADE), at most 12 times (MUSIC_MAX_REPEATS);
 *  - then music_volume 0.6, a 2 s fade in and out (music_fade, at most a third of the film);
 *  - ducked under the speech as ffmpeg's sidechaincompress does it (rms detection, ratio 4, attack 5 ms, release
 *    350 ms, makeup 1), the threshold from music_duck 0.5 (duck_threshold): 10.67 dB under the voice. ffmpeg 6.1.1
 *    ducks a steady tone at that level by 10.0 dB (measured; tests/MixT.java), this code by 10.05 dB; the desktop
 *    measured 10.8 dB on a real take. The key
 *    is the voice's own level (its 90th percentile window) where the desktop assumes -20 dBFS.
 * No Android imports: tested on the PC (MixT).
 */
final class Music {
    private Music() {}

    /** All sections' voices joined in order, each exactly p.samples long (a short file ends in silence). */
    static short[] voices(java.util.List<Cut.Part> parts) throws java.io.IOException {
        long total = Cut.totalSamples(parts);
        short[] out = new short[(int) total];
        int at = 0;
        for (Cut.Part p : parts) {
            short[] x = Tighten.read(p.wav);
            System.arraycopy(x, 0, out, at, (int) Math.min(x.length, p.samples));
            at += (int) p.samples;
        }
        return out;
    }

    /**
     * The film's sound with the music under it, written to out (one WAV as long as all sections), as one part for
     * Maker's sound. track is the music as mono 48 kHz (toMono48k).
     */
    static Cut.Part under(java.util.List<Cut.Part> parts, short[] track, java.io.File out) throws java.io.IOException {
        short[] v = voices(parts);
        double gain = gainDb(lufs(track, Cut.FS), lufs(v, Cut.FS));
        int[] span = audible(track, Cut.FS, lufs(track, Cut.FS));
        float[] bed = bed(track, span, v.length, Cut.FS);
        mix(v, bed, Cut.FS, gain, keyDb(v, Cut.FS));
        Tighten.write(out, v, Cut.FS);
        Cut.Part p = new Cut.Part();
        p.label = "sound"; p.wav = out; p.samples = v.length; p.frames = Cut.frames(v.length);
        return p;
    }

    static final double VOLUME = 0.6, FADE = 2.0, DUCK = 0.5, DUCK_RATIO = 4.0, DUCK_MAX_DB = 16.0;
    static final double MAX_LIFT_DB = 30.0, MAX_CUT_DB = -20.0, ENDS_BELOW_DB = 18.0, CROSSFADE = 5.0;
    static final int MAX_REPEATS = 12;
    static final double ATTACK_MS = 5, RELEASE_MS = 350;

    // K-weighting at 48 kHz (ITU-R BS.1770-4): a high shelf, then a high pass.
    private static final double[] SB = { 1.53512485958697, -2.69169618940638, 1.19839281085285 }, SA = { -1.69065929318241, 0.73248077421585 };
    private static final double[] HB = { 1.0, -2.0, 1.0 }, HA = { -1.99004745483398, 0.99007225036621 };

    /** Integrated loudness in LUFS of 48 kHz mono, or NaN when nothing is above the -70 LUFS gate. */
    static double lufs(short[] x, int fs) {
        // 0.18: summed per 100 ms step as it is filtered (one double per step, not per sample: a 10 min track was 220 MB).
        int n = x.length, block = (int) (0.4 * fs), step = (int) (0.1 * fs), per = block / step;
        if (n < block) return Double.NaN;
        double[] steps = new double[n / step];
        double a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0;
        for (int i = 0; i < steps.length * step; i++) {
            double v = x[i] / 32768.0;
            double s = SB[0] * v + SB[1] * a1 + SB[2] * a2 - SA[0] * b1 - SA[1] * b2;
            a2 = a1; a1 = v; b2 = b1; b1 = s;
            double h = HB[0] * s + HB[1] * c1 + HB[2] * c2 - HA[0] * d1 - HA[1] * d2;
            c2 = c1; c1 = s; d2 = d1; d1 = h;
            steps[i / step] += h * h;
        }
        int m = (n - block) / step + 1;
        double[] z = new double[m];
        for (int b = 0; b < m; b++) { double run = 0; for (int j = 0; j < per; j++) run += steps[b + j]; z[b] = run / block; }
        double sum = 0; int k = 0;
        for (double v : z) if (-0.691 + 10 * Math.log10(v + 1e-30) > -70) { sum += v; k++; }
        if (k == 0) return Double.NaN;
        double rel = -0.691 + 10 * Math.log10(sum / k) - 10;
        sum = 0; k = 0;
        for (double v : z) { double l = -0.691 + 10 * Math.log10(v + 1e-30); if (l > -70 && l > rel) { sum += v; k++; } }
        return k == 0 ? Double.NaN : -0.691 + 10 * Math.log10(sum / k);
    }

    /** The gain in dB that brings music at `music` LUFS to `target` LUFS; 0 when either is unknown. */
    static double gainDb(double music, double target) {
        if (Double.isNaN(music) || Double.isNaN(target)) return 0;
        return Math.max(MAX_CUT_DB, Math.min(MAX_LIFT_DB, target - music));
    }

    /** First and last sample (end exclusive) of the audible track: 50 ms windows not more than 18 dB under its loudness. */
    static int[] audible(short[] x, int fs, double lufs) {
        double line = Double.isNaN(lufs) ? -50 : lufs - ENDS_BELOW_DB;
        double[] lv = Tighten.levels(x, fs);
        int n = Math.max(1, (int) Math.round(fs * Tighten.WINDOW)), a = 0, b = lv.length;
        while (a < lv.length && lv[a] < line) a++;
        while (b > a && lv[b - 1] < line) b--;
        if ((b - a) * Tighten.WINDOW < 1.0) return new int[] { 0, x.length };
        return new int[] { a * n, Math.min(x.length, b * n) };
    }

    /** The track's audible part repeated with a linear crossfade until `total` samples, silence after 12 repeats. */
    static float[] bed(short[] x, int[] span, int total, int fs) {
        float[] out = new float[total];
        int len = span[1] - span[0];
        if (len <= 0) return out;
        int d = (int) Math.min(CROSSFADE * fs, len / 3.0);
        int at = 0;
        for (int r = 0; r < MAX_REPEATS && at < total; r++) {
            for (int i = 0; i < len && at + i < total; i++) {
                double g = 1;
                if (r > 0 && i < d) g = i / (double) d;                       // this copy fades in under the last one's tail
                if (i >= len - d) g = Math.min(g, (len - i) / (double) d);    // and fades out under the next one
                out[at + i] += (float) (x[span[0] + i] / 32768.0 * g);
            }
            at += len - d;
        }
        return out;
    }

    /** sidechaincompress's threshold (linear) for music_duck `duck`, against a voice at keyDb dBFS. */
    static double threshold(double duck, double keyDb) {
        double want = DUCK_MAX_DB * Math.max(0, Math.min(1, duck));
        double head = want / (1 - 1 / DUCK_RATIO);
        return Math.pow(10, (keyDb - head) / 20);
    }

    /**
     * Mixes the bed under the voice, in place: voice + bed x gain x volume x fades x ducking. The ducking follows the
     * voice as sidechaincompress does (rms detection; attack and release coefficients as ffmpeg computes them).
     */
    static void mix(short[] voice, float[] bed, int fs, double gainDb, double keyDb) {
        int n = voice.length;
        double g = Math.pow(10, gainDb / 20) * VOLUME, thr = threshold(DUCK, keyDb);
        double fade = Math.min(FADE, n / (double) fs / 3.0) * fs;
        double att = Math.min(1, 1 / (ATTACK_MS * fs / 4000.0)), rel = Math.min(1, 1 / (RELEASE_MS * fs / 4000.0));
        double slope = 0;
        for (int i = 0; i < n; i++) {
            double k = voice[i] / 32768.0, sq = k * k;
            slope += (sq - slope) * (sq > slope ? att : rel);
            double det = Math.sqrt(Math.max(0, slope)), duck = det > thr ? Math.pow(thr / det, 1 - 1 / DUCK_RATIO) : 1;
            double f = 1;
            if (fade > 0 && i < fade) f = i / fade;
            if (fade > 0 && i > n - fade) f = Math.min(f, (n - i) / fade);
            double m = (i < bed.length ? bed[i] : 0) * g * f * duck;
            double s = voice[i] + m * 32768.0;
            voice[i] = (short) Math.max(-32768, Math.min(32767, Math.round(s)));
        }
    }

    /** The voice's speaking level in dBFS: the 90th percentile of its 50 ms windows (the desktop assumes -20). */
    static double keyDb(short[] voice, int fs) {
        double[] lv = Tighten.levels(voice, fs);
        return lv.length == 0 ? -20 : Tighten.percentile(lv, 90);
    }

    /** Music samples (mono 48 kHz) a film of filmSamples needs: the film plus 60 s, as the track's quiet start is cut off. */
    static long needed(long filmSamples) { return filmSamples + 60L * Cut.FS; }

    /**
     * toMono48k piece by piece (0.18): the decoder's buffers go in as they come, only `max` samples are kept. 0.16 held
     * the whole decoded file several times over (raw bytes growing by doubling, their copy, the shorts, a double per
     * frame) and a long track asked for 210 MB at once on his phone. Gives exactly what toMono48k gives (MixT).
     */
    static final class Mono48k {
        final int ch, rate; final long max;
        private short[] out = new short[0];
        private int n;              // output samples so far
        private long frames;        // input frames so far
        private double last;        // the mono value of input frame frames-1

        Mono48k(int channels, int rate, long max) { this.ch = Math.max(1, channels); this.rate = rate; this.max = max; }

        boolean full() { return n >= max; }

        private void put(double v) {
            if (n == out.length) out = java.util.Arrays.copyOf(out, (int) Math.min(max, Math.max(Cut.FS, out.length + (long) out.length / 2)));
            out[n++] = (short) Math.max(-32768, Math.min(32767, Math.round(v)));
        }

        /** Interleaved 16-bit samples pcm[from .. from+len), len a whole number of frames. */
        void feed(short[] pcm, int from, int len) {
            int k = len / ch;
            if (k <= 0 || full()) return;
            double[] mono = new double[k];
            for (int i = 0; i < k; i++) { double s = 0; for (int c = 0; c < ch; c++) s += pcm[from + i * ch + c]; mono[i] = s / ch; }
            long base = frames, end = base + k;      // this piece holds input frames base .. end-1
            while (!full()) {
                if (rate == Cut.FS) { long a = n; if (a >= end) break; put(mono[(int) (a - base)]); continue; }
                double t = n * (double) rate / Cut.FS; long a = (long) t; double fr = t - a;
                if (a + 1 >= end) break;             // needs a frame of the next piece
                double va = a < base ? last : mono[(int) (a - base)], vb = mono[(int) (a + 1 - base)];
                put(va * (1 - fr) + vb * fr);
            }
            last = mono[k - 1]; frames = end;
        }

        /** The samples read, ending as toMono48k ends (the last frame held, as many samples as the input's length gives). */
        short[] finish() {
            long want = Math.min(max, rate == Cut.FS ? frames : frames * Cut.FS / rate);
            while (n < want) put(last);
            return n == out.length ? out : java.util.Arrays.copyOf(out, n);
        }
    }

    /** Mono 48 kHz from interleaved 16-bit PCM at any rate and channel count (channels averaged, linear resampling). */
    static short[] toMono48k(short[] pcm, int channels, int rate) {
        int frames = pcm.length / Math.max(1, channels);
        double[] mono = new double[frames];
        for (int i = 0; i < frames; i++) { double s = 0; for (int c = 0; c < channels; c++) s += pcm[i * channels + c]; mono[i] = s / channels; }
        if (rate == Cut.FS) { short[] o = new short[frames]; for (int i = 0; i < frames; i++) o[i] = (short) Math.round(mono[i]); return o; }
        int n = (int) ((long) frames * Cut.FS / rate);
        short[] o = new short[n];
        for (int i = 0; i < n; i++) {
            double t = i * (double) rate / Cut.FS; int a = (int) t; double fr = t - a;
            double v = a + 1 < frames ? mono[a] * (1 - fr) + mono[a + 1] * fr : (a < frames ? mono[a] : 0);
            o[i] = (short) Math.max(-32768, Math.min(32767, Math.round(v)));
        }
        return o;
    }
}
