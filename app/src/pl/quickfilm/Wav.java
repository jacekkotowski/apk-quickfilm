package pl.quickfilm;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;

/** A mono 16-bit PCM WAV written as it is recorded; the sizes in the header are filled in by close(). No Android imports. */
final class Wav implements AutoCloseable {
    private final RandomAccessFile f; private final int fs; private long samples; private byte[] buf = new byte[0];

    Wav(File file, int fs) throws IOException {
        this.fs = fs;
        f = new RandomAccessFile(file, "rw");
        f.setLength(0);
        f.write(header(fs, 0));
    }

    static byte[] header(int fs, long samples) {
        long data = samples * 2;
        byte[] h = new byte[44];
        put(h, 0, "RIFF"); le(h, 4, 36 + data, 4); put(h, 8, "WAVE"); put(h, 12, "fmt ");
        le(h, 16, 16, 4); le(h, 20, 1, 2); le(h, 22, 1, 2); le(h, 24, fs, 4); le(h, 28, fs * 2L, 4); le(h, 32, 2, 2); le(h, 34, 16, 2);
        put(h, 36, "data"); le(h, 40, data, 4);
        return h;
    }
    private static void put(byte[] h, int at, String s) { for (int i = 0; i < 4; i++) h[at + i] = (byte) s.charAt(i); }
    private static void le(byte[] h, int at, long v, int bytes) { for (int i = 0; i < bytes; i++) h[at + i] = (byte) (v >> (8 * i)); }

    void write(short[] pcm, int off, int len) throws IOException {
        if (len <= 0) return;
        if (buf.length < 2 * len) buf = new byte[2 * len];
        for (int i = 0; i < len; i++) { short v = pcm[off + i]; buf[2 * i] = (byte) v; buf[2 * i + 1] = (byte) (v >> 8); }
        f.write(buf, 0, 2 * len);
        samples += len;
    }

    long samples() { return samples; }
    double seconds() { return samples / (double) fs; }

    @Override public void close() throws IOException {
        f.seek(0);
        f.write(header(fs, samples));
        f.close();
    }
}
