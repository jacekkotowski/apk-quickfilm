package pl.quickfilm;

/**
 * The voice path of a take, at 48 kHz. From FlatRaster pl.dyktafon.VoiceChain (Codec2 Recorder 2.7): low cut, denoise
 * (Wiener, measured room), voice detection, its gate, treble lift, consonant lift, automatic level, compressor (the
 * evener), look-ahead limiter. Its header: "at another sample rate every filter keeps its corner frequency and every
 * smoother its time constant", so the 8 kHz numbers stand at 48 kHz (tests/RecT.java checks that).
 *
 * Added from the desktop chain (ai-film-lab-v2 film/ffilm/audio.py), which FlatRaster lacks:
 *  - the low cut at 80 Hz (VOICE_FLOOR_HZ, line 165) instead of FlatRaster's 180 Hz default;
 *  - warmth, +2.5 dB at 110 Hz, Q 0.7, right after the low cut (VOICE_WARMTH_HZ/DB, lines 172-173; voice_tone, line 205);
 *  - the second gate after the evener (SecondGate), listening to the voice before the automatic level;
 *  - 0.16: the voice character after both gates, where the desktop measured it (VOICE_CHARACTER, audio.py:192):
 *    lowshelf 180 Hz +2 dB (chest), equalizer 3200 Hz Q 1 +2 dB (consonants), highshelf 9000 Hz -2.5 dB (softer top).
 *    The phone's own treble and consonant lifts stay in front of it, so they add up (not measured on a real take).
 * -14 LUFS is set later, on the whole film (step 3). Also gives the 400 ms level the prompter follows.
 * No Android imports.
 */
final class VoiceChain {
    static final int FS = 48000, FRAME = 960; // 20 ms
    static final double LOW_CUT_HZ = 80, WARMTH_HZ = 110, WARMTH_Q = 0.7, WARMTH_DB = 2.5;
    /** Limiter ceilings of FlatRaster: Codec 2 level (its numbers are written at it), and recordings. */
    static final double CEILING_C2 = 11000, CEILING = 18000;
    private static final double AUTO_PEAK_C2 = 8000, MAX_AUTO_GAIN_C2 = 40;
    private static final double FULL = 32768.0 * 32768.0;

    final Denoiser den; final Vad vad; final SecondGate gate2; final double ceiling;
    private final int n, fs; private final double[] x; private final double trebleK, shelfA, scale, autoPeak, maxAutoGain;
    private final Biquad lowCut, warmth;
    private final Biquad[] character;
    /** The desktop's voice character on (0.16); off only to compare in tests. */
    boolean characterOn = true;
    private final double hfA, maxLift;
    private final double gateUp, gateDown, envUp, envDown, floorDown, floorRise, ratioRate, liftUp, liftDown;
    private double lpHf, envH, envL, floorH = -1, liftG, avgRatio = -1;
    private double shelf, rmsFloor = -1, gain;
    double level, rawLevel, meter, currentGain, peakOut;
    boolean inputClipped, frameClipped, voice;
    private final double gateFloor; private final int gateFrames; private int gateHold; private double gateG = 1;
    private final Compressor comp;
    private final Limiter limiter;
    private final int sensitivity; private final double hold;
    // The prompter's level: mean square over the last 400 ms of the low-cut input (as ebur128's momentary loudness).
    private final double[] msRing; private int msW, msN; private double msSum;
    /** dBFS over the last 400 ms of the input after the low cut; -120 until 400 ms have been heard. */
    double momentaryDb = -120;

    /** The desktop's VOICE_CHARACTER (audio.py:192), in its order: chest, consonants, softer top. */
    static Biquad[] character(int fs) {
        return new Biquad[] { Biquad.lowShelf(fs, 180, 2), Biquad.peak(fs, 3200, 1.0, 2.0), Biquad.highShelf(fs, 9000, -2.5) };
    }

    private double character(double y) {
        if (!characterOn) return y;
        for (Biquad b : character) y = b.process(y);
        return y;
    }

    /** A step tuned per sample at 8 kHz, for this sample rate. */
    private double per(double a8) { return 1 - Math.pow(1 - a8, 8000.0 / fs); }

    /** The film chain: Codec2 Recorder's defaults (denoise on, floor 0.18, treble 1, lift 6 dB, gate 12 dB, compressor 3:1,
     *  sensitivity 5, hold 1 s) with the desktop's 80 Hz low cut, at 48 kHz in 20 ms frames. */
    static VoiceChain forFilm() { return new VoiceChain(FS, CEILING, FRAME, true, 0.18, 1, null, LOW_CUT_HZ, 6, 12, 3, 5, 1); }

    VoiceChain(int fs, double ceiling, int frameSamples, boolean denoise, double floor, int treble, double[] noiseProfile,
               double lowCutHz, double liftDb, double gateDb, double compRatio, int sensitivity, double hold) {
        this.fs = fs; this.ceiling = ceiling; this.sensitivity = sensitivity; this.hold = hold;
        scale = ceiling / CEILING_C2; autoPeak = AUTO_PEAK_C2 * scale; maxAutoGain = MAX_AUTO_GAIN_C2 * scale;
        gain = 4 * scale;
        comp = new Compressor(compRatio, fs, scale);
        limiter = new Limiter(ceiling, 64 * fs / 8000, fs);
        gate2 = new SecondGate(fs);
        int frameMs = frameSamples * 1000 / fs;
        gateFloor = Math.pow(10, -Math.abs(gateDb) / 20); gateFrames = Math.max(1, 300 / frameMs);
        start = (int) Math.round(START_S * 1000 / frameMs);
        n = frameSamples; x = new double[n];
        den = new Denoiser(fs, n, noiseProfile); den.reduce = denoise; den.floor = floor;
        vad = new Vad(frameMs);
        trebleK = treble == 0 ? 0 : treble == 1 ? 1.0 : 2.2;
        shelfA = Math.exp(-2 * Math.PI * 1500 / fs);
        lowCut = Biquad.highPass(fs, Math.max(40, lowCutHz));
        warmth = Biquad.peak(fs, WARMTH_HZ, WARMTH_Q, WARMTH_DB);
        character = character(fs);
        hfA = Math.exp(-2 * Math.PI * 2000 / fs);
        maxLift = Math.pow(10, liftDb / 20) - 1;
        gateUp = per(0.012); gateDown = per(0.0012); envUp = per(0.3); envDown = per(0.015); floorDown = per(0.01);
        floorRise = Math.pow(1.00002, 8000.0 / fs); ratioRate = per(0.00008); liftUp = per(0.02); liftDown = per(0.003);
        msRing = new double[Math.max(1, 400 / frameMs)];
    }

    /**
     * 0.61: a microphone's start is not the room. It can give digital silence first and then fade in
     * (https://stackoverflow.com/questions/54763550: about 10,000 samples of zeros, then growing). From 0.3 s of zeros the
     * chain learned a room of nothing and for about 2 s made the real one as loud as the voice (tests/RecT.java; the
     * emulator's microphone does it too). Since 0.61 a take begins 2 s after the microphone, so it began with that noise.
     * So the chain passes over everything up to START_S after the first sound: it gives silence there and learns nothing.
     * Only before a take (begin): a phone that gives zeros in a quiet room gives its first sound with his first word.
     */
    static final double START_S = 0.5;
    private boolean sound; private int start;

    /** True once the microphone's start is over and the chain works. */
    boolean listening() { return sound && start == 0; }

    /** Digital silence: no sample past 2 of 32768 (-84 dBFS); a quiet room's own noise reaches further in every 20 ms. */
    static boolean silent(short[] pcm) { for (short s : pcm) if (s > 2 || s < -2) return false; return true; }

    /** A take runs: from here on nothing is passed over. */
    void begin() { sound = true; start = 0; }

    /** Before a take: the chain for this frame, itself or a new one when the microphone falls silent after a sound (a click as
     *  it starts). */
    VoiceChain next(short[] raw) { return sound && silent(raw) ? forFilm() : this; }

    /** Processes one frame (n samples) in place; automatic level. Returns true while voice is present. */
    boolean process(short[] pcm) { return process(pcm, -100); }

    /** manualDb of -100 means automatic level. */
    boolean process(short[] pcm, int manualDb) {
        if (!listening()) {
            if (!sound) sound = !silent(pcm);
            if (sound) start--;
            java.util.Arrays.fill(pcm, (short) 0);
            return false;
        }
        double sum = 0, rawPk = 1; for (int i = 0; i < n; i++) rawPk = Math.max(rawPk, Math.abs((int) pcm[i]));
        frameClipped = rawPk >= 32000; rawLevel = Math.max(0, Math.min(1, 1 + 20 * Math.log10(rawPk / 32767) / 40));
        double cutSum = 0;
        for (int i = 0; i < n; i++) {
            if (Math.abs(pcm[i]) >= 32000) inputClipped = true;
            double y = lowCut.process(pcm[i]);
            cutSum += y * y;
            y = warmth.process(y);
            x[i] = y; sum += y * y;
        }
        msSum += cutSum / n - msRing[msW]; msRing[msW] = cutSum / n; msW = (msW + 1) % msRing.length;
        if (msN < msRing.length) msN++;
        momentaryDb = msN < msRing.length ? -120 : 10 * Math.log10(Math.max(msSum, 0) / msRing.length / FULL + 1e-12);
        den.process(x, n);
        den.takeScore();
        voice = vad.update(den.takeBandDb(), sensitivity, hold);
        meter = vad.meter;
        // FlatRaster's gate: lowers pauses only. Denoiser delay gives it a head start, and the hold protects word endings.
        if (vad.aboveDb > 6) gateHold = gateFrames; else if (gateHold > 0) gateHold--;
        double gateTarget = gateHold > 0 ? 1 : gateFloor;
        for (int i = 0; i < n; i++) { gateG += (gateTarget > gateG ? gateUp : gateDown) * (gateTarget - gateG); x[i] *= gateG; }
        double rms = Math.sqrt(sum / n), peak = 1;
        for (int i = 0; i < n; i++) { shelf = shelfA * shelf + (1 - shelfA) * x[i]; x[i] += trebleK * (x[i] - shelf); lift(i); double a = Math.abs(x[i]); if (a > peak) peak = a; }
        // Automatic level: drop fast on peaks, rise only when clearly above the background.
        if (rmsFloor < 0) rmsFloor = Math.max(rms, 1);
        else if (rms < rmsFloor) rmsFloor = 0.7 * rmsFloor + 0.3 * Math.max(rms, 1); else rmsFloor *= 1.003;
        double target;
        if (manualDb > -100) target = Math.pow(10, manualDb / 20.0) * scale;
        else {
            double want = Math.min(maxAutoGain, autoPeak / peak);
            if (want < gain) target = gain + 0.4 * (want - gain);
            else if (rms > 2 * rmsFloor) target = gain + 0.04 * (want - gain);
            else target = gain;
        }
        currentGain = target / scale;
        double outPk = 0, step = (target - gain) / n;
        for (int i = 0; i < n; i++) {
            gain += step; // ramp within the frame so the level never jumps
            double y = limiter.process(character(gate2.process(comp.process(x[i] * gain), x[i])));
            pcm[i] = (short) Math.round(y);
            outPk = Math.max(outPk, Math.abs(y));
        }
        gain = target;
        peakOut = Math.max(peakOut, outPk);
        level = Math.max(0, Math.min(1, 1 + 20 * Math.log10(Math.max(outPk, 1) / ceiling) / 40));
        return voice;
    }

    /** Consonant lift: raises the band above 2 kHz only where it briefly stands out as an s, sh, t or k. */
    private void lift(int i) {
        lpHf = hfA * lpHf + (1 - hfA) * x[i];
        double hf = x[i] - lpHf, ah = Math.abs(hf), al = Math.abs(lpHf);
        envH += (ah > envH ? envUp : envDown) * (ah - envH);
        envL += (al > envL ? envUp : envDown) * (al - envL);
        if (floorH < 0) floorH = envH;
        else if (envH < floorH) floorH += floorDown * (envH - floorH); else floorH *= floorRise;
        double ratio = envH / (envL + 1);
        if (avgRatio < 0) avgRatio = ratio;
        double aboveFloor = envH / (floorH + 1);
        if (aboveFloor > 2) avgRatio += ratioRate * (ratio - avgRatio);
        double dominant = Math.max(0, Math.min(1, (ratio / (avgRatio + 0.005) - 1.2) / 1.0));
        double aboveNoise = Math.max(0, Math.min(1, (aboveFloor - 2) / 2));
        double target = maxLift * dominant * aboveNoise;
        liftG += (target > liftG ? liftUp : liftDown) * (target - liftG);
        x[i] = lpHf + hf * (1 + liftG);
    }
}
