package pl.quickfilm;

/** One second-order filter (RBJ cookbook), direct form II transposed. No Android imports. */
final class Biquad {
    private final double b0, b1, b2, a1, a2;
    private double z1, z2;

    private Biquad(double b0, double b1, double b2, double a0, double a1, double a2) {
        this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    }

    /** Butterworth high-pass (Q = 0.707), as FlatRaster's rumble cut. */
    static Biquad highPass(int fs, double hz) {
        double w = 2 * Math.PI * hz / fs, q = Math.sqrt(0.5), al = Math.sin(w) / (2 * q), c = Math.cos(w);
        return new Biquad((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
    }

    /** Peaking EQ: gainDb at hz, width set by q; as ffmpeg's equalizer=f=..:width_type=q:w=..:g=.. */
    static Biquad peak(int fs, double hz, double q, double gainDb) {
        double A = Math.pow(10, gainDb / 40), w = 2 * Math.PI * hz / fs, al = Math.sin(w) / (2 * q), c = Math.cos(w);
        return new Biquad(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
    }

    double process(double x) {
        double y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        return y;
    }
}
