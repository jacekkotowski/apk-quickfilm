package pl.quickfilm;

import java.util.Locale;

/** Pure helpers for serving pages from assets and files (no Android imports, so the PC tests can run them). */
public final class Serve {
    private Serve() {}

    public static final String HOST = "appassets.local";

    /** MIME type from the file name's ending. */
    public static String mime(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        int dot = n.lastIndexOf('.');
        String e = dot < 0 ? "" : n.substring(dot + 1);
        switch (e) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "svg": return "image/svg+xml";
            case "txt": case "md": return "text/plain";
            case "mp4": return "video/mp4";
            case "wav": return "audio/wav";
            case "onnx": return "application/octet-stream";
            default: return "application/octet-stream";
        }
    }

    /** True for types the WebView should read as UTF-8 text. */
    public static boolean isText(String mime) {
        return mime.startsWith("text/") || mime.equals("application/json") || mime.equals("image/svg+xml");
    }

    /**
     * The path inside the origin for a request path like "/depth/depth.html", or null when it must be refused
     * (parent folders, backslashes, empty segments with dots). "/" means films.html.
     */
    public static String cleanPath(String urlPath) {
        if (urlPath == null) return null;
        String p = urlPath;
        while (p.startsWith("/")) p = p.substring(1);
        if (p.isEmpty()) return "films.html";
        if (p.indexOf('\\') >= 0 || p.indexOf('\0') >= 0) return null;
        for (String seg : p.split("/", -1)) if (seg.equals("..") || seg.equals(".")) return null;
        return p;
    }

    /**
     * True for the depth page and the onnxruntime files it loads: these are served with the
     * cross-origin isolation headers (COOP same-origin, COEP require-corp), so the page may get
     * SharedArrayBuffer and run wasm on more than one thread. Other pages are left as they were.
     */
    public static boolean isolated(String path) {
        return path != null && (path.startsWith("depth/") || path.startsWith("vendor/onnxruntime-web/"));
    }

    /**
     * 0.60: the page above a page, where BACK goes when the WebView has no history (its page was opened again): the Record
     * page's film, for any other page the films; null on the films page itself (BACK leaves the app).
     */
    public static String up(String url) {
        String home = "https://" + HOST + "/";
        if (url == null || !url.startsWith(home)) return null;
        String p = url.substring(home.length()), q = "";
        int h = p.indexOf('#'); if (h >= 0) p = p.substring(0, h);
        int i = p.indexOf('?'); if (i >= 0) { q = p.substring(i + 1); p = p.substring(0, i); }
        if (p.isEmpty() || p.equals("films.html")) return null;
        if (p.equals("record.html")) for (String kv : q.split("&")) if (kv.startsWith("id=") && kv.length() > 3) return home + "write.html?" + kv;
        return home + "films.html";
    }

    /** A bare file name (no folders) or null. */
    public static String safeName(String name) {
        if (name == null) return null;
        String n = name.trim();
        if (n.isEmpty() || n.length() > 120 || n.equals(".") || n.equals("..")) return null;
        if (n.indexOf('/') >= 0 || n.indexOf('\\') >= 0 || n.indexOf('\0') >= 0) return null;
        return n;
    }

    /**
     * Parses "bytes=a-b", "bytes=a-" or "bytes=-n" for a file of length len.
     * Returns {start, end} inclusive, or null when there is no usable single range.
     */
    public static long[] range(String header, long len) {
        if (header == null || len <= 0) return null;
        String h = header.trim();
        if (!h.startsWith("bytes=") || h.indexOf(',') >= 0) return null;
        String r = h.substring(6).trim();
        int dash = r.indexOf('-');
        if (dash < 0) return null;
        String a = r.substring(0, dash).trim(), b = r.substring(dash + 1).trim();
        try {
            long s, e;
            if (a.isEmpty()) {
                long n = Long.parseLong(b);
                if (n <= 0) return null;
                s = Math.max(0, len - n); e = len - 1;
            } else {
                s = Long.parseLong(a);
                e = b.isEmpty() ? len - 1 : Math.min(Long.parseLong(b), len - 1);
            }
            if (s < 0 || s > e || s >= len) return null;
            return new long[]{s, e};
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    /**
     * The body of a range response: the file from its FIRST byte up to and including the range's last byte.
     * Android WebView applies the request's Range itself to the stream it is given: it skips to the range's first
     * byte before reading (Chromium bug 571186732, AndroidStreamReaderURLLoader). A body that already started at
     * that byte was skipped twice, and an MP4 failed with "FFmpegDemuxer: data source error" whenever the player
     * jumped ahead (QuickFilm 0.4 to 0.8). available() is what is left, so WebView's range check passes.
     */
    public static java.io.InputStream rangeBody(java.io.InputStream file, long[] rg) {
        final java.io.InputStream in = file; final long[] left = { rg[1] + 1 };
        return new java.io.InputStream() {
            @Override public int read() throws java.io.IOException { if (left[0] <= 0) return -1; int b = in.read(); if (b >= 0) left[0]--; return b; }
            @Override public int read(byte[] b, int o, int l) throws java.io.IOException {
                if (left[0] <= 0) return -1;
                int k = in.read(b, o, (int) Math.min(l, left[0])); if (k > 0) left[0] -= k; return k;
            }
            @Override public long skip(long n) throws java.io.IOException { long k = in.skip(Math.min(n, left[0])); if (k > 0) left[0] -= k; return Math.max(0, k); }
            @Override public int available() { return (int) Math.min(Integer.MAX_VALUE, left[0]); }
            @Override public void close() throws java.io.IOException { in.close(); }
        };
    }
}
