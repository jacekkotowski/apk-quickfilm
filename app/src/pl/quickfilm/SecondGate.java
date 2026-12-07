package pl.quickfilm;

/**
 * The second gate: after the evener (compressor), it shuts the gaps again for anything the evener lifted.
 * Numbers from the desktop chain (ai-film-lab-v2 film/ffilm/audio.py): agate ratio 9, attack 10 ms, release 250 ms,
 * knee 4 (NOISE_GATE, line 153); its line drawn 35% of the way from the room to the voice (GATE_FRACTION, line 528),
 * room and voice being the 10th and 90th percentiles of 50 ms windows (tuning_for, line 548); no gate when they are under
 * 12 dB apart (TRUST_RANGE_DB, line 545). As ffmpeg's agate (libavfilter/af_agate.c, read 2026-12-07): the level is
 * the mean square, smoothed by steps of 1 / (ms x rate / 4000), so 10 ms and 250 ms are time constants of 2.5 and
 * 62.5 ms; knee 4 is a factor on the power, the line +-3 dB; the deepest cut is its default range 0.06125 (-24.3 dB).
 * agate's knee is a Hermite curve; this one is a quadratic that meets the same two lines.
 * The desktop measures the whole take first; here the percentiles are of the last 20 s, so the gate learns as it goes.
 * It listens to a side signal: in VoiceChain the voice before the automatic level, because that level moves during a
 * take (31 dB in the synthetic test) and a room learned at one gain is wrong at the next. The level lifts the room and
 * the voice alike, so the line 35% of the way between them is the same line.
 * No Android imports.
 */
final class SecondGate {
    static final double RATIO = 9, ATTACK_S = 0.010, RELEASE_S = 0.250, KNEE = 4, RANGE = 0.06125;
    /** Half the knee's width in dB: agate's knee factor on the power, 10 log10(sqrt(4)) = 3.01 dB. */
    static final double HALF_KNEE_DB = 10 * Math.log10(Math.sqrt(KNEE));
    static final double FRACTION = 0.35, TRUST_DB = 12, WINDOW_S = 0.050, HISTORY_S = 20;
    private static final double FULL = 32768.0 * 32768.0;
    private final int window; private final double att, rel, floorDb;
    private final double[] ring; private int ringN, ringW, sinceUpdate, inWindow;
    private double sum, env;
    /** The gate's line in dBFS, or NaN while open (room and voice not yet told apart). */
    double threshold = Double.NaN, roomDb = Double.NaN, voiceDb = Double.NaN;
    /** The last gain applied, 0..1. */
    double gain = 1;

    SecondGate(int fs) {
        window = (int) Math.round(fs * WINDOW_S);
        ring = new double[(int) Math.round(HISTORY_S / WINDOW_S)];
        att = Math.min(1, 1 / (ATTACK_S * 1000 * fs / 4000)); rel = Math.min(1, 1 / (RELEASE_S * 1000 * fs / 4000));
        floorDb = 20 * Math.log10(RANGE);
    }

    /** Gain in dB for a level d dB above the line: 0 above, a downward expander of RATIO below, soft across the knee. */
    static double gainDb(double d) {
        double h = HALF_KNEE_DB, g;
        if (d >= h) g = 0;
        else if (d <= -h) g = (RATIO - 1) * d;
        else { double k = h - d; g = -(RATIO - 1) * k * k / (4 * h); }
        return Math.max(20 * Math.log10(RANGE), g);
    }

    /** Gates x by the level of x itself. */
    double process(double x) { return process(x, x); }

    /** Gates x by the level of side. */
    double process(double x, double side) {
        double p = side * side;
        sum += p;
        if (++inWindow >= window) { learn(10 * Math.log10(sum / inWindow / FULL + 1e-12)); sum = 0; inWindow = 0; }
        env += (p > env ? att : rel) * (p - env);
        if (Double.isNaN(threshold)) { gain = 1; return x; }
        double lvl = 10 * Math.log10(env / FULL + 1e-12);
        gain = Math.pow(10, Math.max(floorDb, gainDb(lvl - threshold)) / 20);
        return x * gain;
    }

    private void learn(double db) {
        ring[ringW] = db; ringW = (ringW + 1) % ring.length; if (ringN < ring.length) ringN++;
        if (++sinceUpdate < 10 || ringN < 20) return; // every half second, after one second
        sinceUpdate = 0;
        double[] c = java.util.Arrays.copyOf(ring, ringN); java.util.Arrays.sort(c);
        roomDb = c[(int) (ringN * 0.10)]; voiceDb = c[Math.min(ringN - 1, (int) (ringN * 0.90))];
        threshold = voiceDb - roomDb < TRUST_DB ? Double.NaN : roomDb + FRACTION * (voiceDb - roomDb);
    }
}
