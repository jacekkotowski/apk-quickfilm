package pl.quickfilm;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.GZIPInputStream;

/**
 * TinyASR (0.72, in place of Whisper base): the words it hears in a take, each with its start and end. The native side is
 * jni/asrjni.c with third_party/tinyasr-c2e03f2 (asrflags.sh); the English model and Silero VAD come in the APK (assets/asr/*.gz,
 * about 32 MB) and are unpacked into files/asr/ when first needed. Measured on the PC against forced-aligned LibriSpeech (Codec2
 * Recorder PLAN.md "TinyASR word times for QuickFilm"): starts a median 0.05 s and p90 0.13 s off once 0.09 s earlier (Align.EARLY),
 * against Whisper base align's 0.08 s and 0.24 s after the snap to pauses; it mishears 7 % of the words, which Align times from their
 * neighbours. No Android imports (tested on the PC).
 */
final class Asr {
    private Asr() {}
    static final String[] FILES = {"en-es-it-pt.tzf", "silero_vad.onnx"};
    static final String BUNDLE = "tinyasr-c2e03f2-en";
    /** Whisper base's files of 0.29 to 0.71, deleted to give the phone its 79 MB back. */
    static final String[] OLD = {"whisper-base-encoder-int8.onnx", "whisper-base-decoder-int8.onnx", "whisper-tiny-encoder-int8.onnx",
        "whisper-tiny-decoder-int8.onnx", "whisper-tokenizer.json"};
    interface Assets { InputStream open(String name) throws IOException; }

    private static boolean loaded; private static String fault;
    static synchronized boolean load() {
        if (loaded) return true;
        if (fault != null) return false;
        try { System.loadLibrary("asr"); loaded = true; return true; } catch (Throwable e) { fault = String.valueOf(e.getMessage()); return false; }
    }

    static native long open(String en, String vad);
    static native byte[] words(long m, float[] x, int n, String text);

    /** Unpacks the models into dir unless this bundle is there already. */
    static synchronized void unpack(File dir, Assets a) throws IOException {
        File mark = new File(dir, "bundle");
        if (mark.exists() && BUNDLE.equals(new String(java.nio.file.Files.readAllBytes(mark.toPath()), StandardCharsets.UTF_8).trim())) return;
        dir.mkdirs(); mark.delete();
        byte[] buf = new byte[1 << 16];
        for (String f : FILES) {
            File part = new File(dir, f + ".part"), to = new File(dir, f);
            try (InputStream in = new GZIPInputStream(new BufferedInputStream(a.open("asr/" + f + ".gz"), 1 << 16)); OutputStream o = new FileOutputStream(part)) {
                for (int k; (k = in.read(buf)) > 0; ) o.write(buf, 0, k);
            }
            if (to.exists()) to.delete();
            if (!part.renameTo(to)) throw new IOException("cannot keep " + f);
        }
        try (OutputStream o = new FileOutputStream(mark)) { o.write(BUNDLE.getBytes(StandardCharsets.UTF_8)); }
    }

    /** The words of tinyasr's JSON arrays ([{"text":..,"start":..,"end":..}, ...][...]), empty ones left out. */
    static List<Words.W> parse(String js) {
        List<Words.W> out = new ArrayList<>(); if (js == null) return out;
        for (int i = js.indexOf("{\"text\":"); i >= 0; i = js.indexOf("{\"text\":", i + 1)) {
            int[] at = {i + 8}; String t = string(js, at).trim();
            double s = number(js, js.indexOf("\"start\":", at[0]) + 8), e = number(js, js.indexOf("\"end\":", at[0]) + 6);
            if (!t.isEmpty()) out.add(new Words.W(t, s, e));
        }
        return out;
    }
    private static String string(String js, int[] at) {
        int i = at[0]; StringBuilder w = new StringBuilder();
        if (i < js.length() && js.charAt(i) == '"') i++;
        for (; i < js.length() && js.charAt(i) != '"'; i++) {
            char c = js.charAt(i);
            if (c == '\\' && i + 1 < js.length()) {
                char d = js.charAt(++i);
                if (d == 'u' && i + 4 < js.length()) { w.append((char) Integer.parseInt(js.substring(i + 1, i + 5), 16)); i += 4; }
                else w.append(d == 'n' || d == 't' || d == 'r' ? ' ' : d);
            } else w.append(c);
        }
        at[0] = i + 1; return w.toString();
    }
    private static double number(String js, int i) {
        if (i < 8) return 0; int j = i; while (j < js.length() && "+-.0123456789eE".indexOf(js.charAt(j)) >= 0) j++;
        try { return Double.parseDouble(js.substring(i, j)); } catch (RuntimeException e) { return 0; }
    }

    /** The models, opened on first use (on a background thread) and kept. */
    static final class Model implements Words.Engine {
        private final File dir; private final Assets a; private long m;
        Model(File dir, Assets a) { this.dir = dir; this.a = a; }
        @Override public synchronized List<Words.W> heard(float[] x, int n, String text) throws IOException {
            if (m == 0) {
                if (!load()) throw new IOException("TinyASR did not load: " + fault);
                unpack(dir, a);
                m = open(new File(dir, FILES[0]).getPath(), new File(dir, FILES[1]).getPath());
                if (m == 0) throw new IOException("the TinyASR model could not be opened");
            }
            byte[] b = words(m, x, n, text);
            if (b == null) throw new IOException("TinyASR could not start");
            return parse(new String(b, StandardCharsets.UTF_8));
        }
    }
}
