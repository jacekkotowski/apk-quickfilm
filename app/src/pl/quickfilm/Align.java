package pl.quickfilm;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * His own text laid on the words TinyASR heard (0.72): the words stay his, the times are TinyASR's. The two lists are lined up by
 * the fewest changes (edit distance on words without case and punctuation); a word of his paired with a heard word, the same or
 * misheard ("50" heard as "fifty"), takes that word's start and end; his words left without one share the time between their
 * neighbours by their letters. No Android imports (tested on the PC, tests/WordsT.java).
 */
final class Align {
    private Align() {}
    /** TinyASR's starts come 0.09 s late against forced alignment (measured, Asr.java); its ends do not. */
    static final double EARLY = 0.09;
    /** Fewer of his words heard exactly than this share: no times (the letters rule is used, as when Whisper failed). */
    static final double MIN_HEARD = 0.4;

    static String norm(String w) { return w.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", ""); }

    /** His words with times, or null when too few of them were heard. */
    static List<Words.W> his(List<String> mine, List<Words.W> heard) {
        int n = mine.size(), m = heard.size();
        if (n == 0 || m == 0) return null;
        String[] a = new String[n], b = new String[m];
        for (int i = 0; i < n; i++) a[i] = norm(mine.get(i));
        for (int j = 0; j < m; j++) b[j] = norm(heard.get(j).w);
        int[][] d = new int[n + 1][m + 1];
        for (int i = 0; i <= n; i++) d[i][0] = i;
        for (int j = 0; j <= m; j++) d[0][j] = j;
        for (int i = 1; i <= n; i++) for (int j = 1; j <= m; j++)
            d[i][j] = Math.min(d[i - 1][j - 1] + (a[i - 1].equals(b[j - 1]) ? 0 : 1), Math.min(d[i - 1][j], d[i][j - 1]) + 1);
        int[] pair = new int[n]; java.util.Arrays.fill(pair, -1); int same = 0;
        for (int i = n, j = m; i > 0 && j > 0; ) {
            boolean eq = a[i - 1].equals(b[j - 1]);
            if (d[i][j] == d[i - 1][j - 1] + (eq ? 0 : 1)) { pair[i - 1] = j - 1; if (eq) same++; i--; j--; }
            else if (d[i][j] == d[i - 1][j] + 1) i--;
            else j--;
        }
        if (same < MIN_HEARD * n) return null;
        double[] s = new double[n], e = new double[n];
        double floor = 0;
        for (int i = 0; i < n; i++) {
            if (pair[i] < 0) { s[i] = Double.NaN; continue; }
            Words.W h = heard.get(pair[i]);
            s[i] = Math.max(floor, h.s - EARLY); e[i] = Math.max(s[i] + 0.05, h.e); floor = s[i];
        }
        double total = heard.get(m - 1).e;
        for (int i = 0; i < n; ) { // his words without a heard one: the gap between their neighbours, by letters
            if (!Double.isNaN(s[i])) { i++; continue; }
            int k = i; while (k < n && Double.isNaN(s[k])) k++;
            double from = i > 0 ? e[i - 1] : Math.max(0, (k < n ? s[k] : total) - 0.3 * (k - i));
            double to = k < n ? s[k] : Math.max(from + 0.3 * (k - i), total);
            if (i > 0 && to - from < 0.05 * (k - i)) from = Math.max(s[i - 1], to - 0.05 * (k - i)); // no gap: squeezed after the one before
            int letters = 0; for (int q = i; q < k; q++) letters += Math.max(1, a[q].length());
            double at = from;
            for (int q = i; q < k; q++) { double len = (to - from) * Math.max(1, a[q].length()) / letters; s[q] = at; e[q] = at + len; at += len; }
            i = k;
        }
        List<Words.W> out = new ArrayList<>();
        for (int i = 0; i < n; i++) out.add(new Words.W(mine.get(i), Math.round(s[i] * 1000) / 1000.0, Math.round(e[i] * 1000) / 1000.0));
        return out;
    }
}
