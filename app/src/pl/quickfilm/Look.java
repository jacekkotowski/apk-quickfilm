package pl.quickfilm;

/**
 * 0.69: the camera's picture in the finished film: brighter shadows and a little contrast, close to his desktop films
 * (ai-film-lab-v2 film/ffilm/render.py `_glow` with his `glow: 0.25`, then `_tone_lut` with old_film's contrast 1.08 and
 * lift 0.03). No grain, scratches, flicker, vignette or paler colours, and not the desktop's slight sharpening.
 *
 * The desktop lifts the lightness (L of Lab) and keeps the colour. Here one number, found from the pixel's brightness, is added
 * to red, green and blue. SHADOW, AT and WIDTH are fitted to the desktop's own code (OpenCV, 8 bit): on greys 0-255 the two
 * differ by 0.8 levels of 255 on average (at most 5), on skin colours at every brightness by 1.1 (at most 7).
 * No Android imports: tested on the PC (PhotoT).
 */
final class Look {
    private Look() {}

    static final double SHADOW = 0.105, AT = 0.10, WIDTH = 0.16, CONTRAST = 1.08, LIFT = 0.03;

    /** GLSL: vec3 look(vec3 c), the same sum as look() below; the numbers are written in from here. */
    static final String GLSL = String.format(java.util.Locale.ROOT,
        "vec3 look(vec3 c){ float d = dot(c, vec3(0.299, 0.587, 0.114)) - %.4f;"
        + " c = clamp(c + %.4f * exp(-d * d * %.4f), 0.0, 1.0);"
        + " return clamp(((c - 0.5) * %.4f + 0.5) * %.4f + %.4f, 0.0, 1.0); } ",
        AT, SHADOW, 1 / (2 * WIDTH * WIDTH), CONTRAST, 1 - LIFT, LIFT);

    /** Red, green, blue 0-255 as the film shows them. */
    static double[] look(double r, double g, double b) {
        double d = (0.299 * r + 0.587 * g + 0.114 * b) / 255 - AT, add = SHADOW * Math.exp(-d * d / (2 * WIDTH * WIDTH));
        return new double[] { tone(r / 255 + add), tone(g / 255 + add), tone(b / 255 + add) };
    }
    private static double tone(double c) {
        c = Math.max(0, Math.min(1, c));
        return 255 * Math.max(0, Math.min(1, ((c - 0.5) * CONTRAST + 0.5) * (1 - LIFT) + LIFT));
    }
}
