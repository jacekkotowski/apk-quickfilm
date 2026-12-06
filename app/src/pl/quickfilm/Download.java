package pl.quickfilm;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/** Downloads one file with a SHA-256 check. No Android imports. Call run() on a background thread. */
public final class Download {
    private Download() {}

    public interface Callback { void state(String state, long done, long total); }

    public static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x & 0xff));
        return sb.toString();
    }

    public static String sha256(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            return hex(md.digest());
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    /**
     * Fetches url into dest. If dest already exists with the right SHA-256 it is kept ("done" at once).
     * A wanted SHA-256 of "" means: do not check. States: progress, done, bad-sha, error:msg.
     */
    public static void run(String url, String wantSha, File dest, String userAgent, Callback cb) {
        String want = wantSha == null ? "" : wantSha.trim().toLowerCase(Locale.ROOT);
        File part = new File(dest.getPath() + ".part");
        try {
            if (dest.isFile() && !want.isEmpty() && sha256(dest).equals(want)) {
                cb.state("done", dest.length(), dest.length());
                return;
            }
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", userAgent);
            c.setInstanceFollowRedirects(true);
            int code = c.getResponseCode();
            if (code != 200) { cb.state("error:HTTP " + code, 0, 0); return; }
            long total = c.getContentLengthLong();
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long done = 0, last = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    md.update(buf, 0, n);
                    done += n;
                    long now = System.currentTimeMillis();
                    if (now - last >= 250) { last = now; cb.state("progress", done, total); }
                }
            }
            if (total >= 0 && done != total) { part.delete(); cb.state("error:short download " + done + " of " + total, done, total); return; }
            String got = hex(md.digest());
            if (!want.isEmpty() && !got.equals(want)) { part.delete(); cb.state("bad-sha", done, total); return; }
            if (dest.exists() && !dest.delete()) { cb.state("error:cannot replace " + dest.getName(), done, total); return; }
            if (!part.renameTo(dest)) { cb.state("error:cannot rename", done, total); return; }
            cb.state("done", done, done);
        } catch (Exception e) {
            part.delete();
            cb.state("error:" + e.getClass().getSimpleName() + ": " + e.getMessage(), 0, 0);
        }
    }
}
