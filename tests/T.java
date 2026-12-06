package pl.quickfilm;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/** PC tests for Serve and Download. Never touches the internet (a local server on 127.0.0.1). */
public class T {
    static int pass = 0, fail = 0;
    static void eq(String name, Object want, Object got) {
        if (String.valueOf(want).equals(String.valueOf(got))) pass++; else { fail++; System.out.println("FAIL " + name + ": want " + want + " got " + got); }
    }

    public static void main(String[] a) throws Exception {
        eq("mime js", "text/javascript", Serve.mime("a/b.js"));
        eq("mime mjs", "text/javascript", Serve.mime("x.MJS"));
        eq("mime wasm", "application/wasm", Serve.mime("ort.wasm"));
        eq("mime json", "application/json", Serve.mime("a.json"));
        eq("mime png", "image/png", Serve.mime("a.png"));
        eq("mime jpg", "image/jpeg", Serve.mime("a.jpg"));
        eq("mime jpeg", "image/jpeg", Serve.mime("a.jpeg"));
        eq("mime onnx", "application/octet-stream", Serve.mime("m.onnx"));
        eq("mime html", "text/html", Serve.mime("index.html"));
        eq("mime none", "application/octet-stream", Serve.mime("noext"));
        eq("path root", "index.html", Serve.cleanPath("/"));
        eq("path ok", "depth/depth.html", Serve.cleanPath("/depth/depth.html"));
        eq("path dotdot", null, Serve.cleanPath("/a/../b"));
        eq("path backslash", null, Serve.cleanPath("/a\\b"));
        eq("the depth page is served isolated", true, Serve.isolated("depth/depth.html"));
        eq("onnxruntime files are served isolated", true, Serve.isolated("vendor/onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs"));
        eq("the start page is not isolated", false, Serve.isolated("index.html"));
        eq("three.js is not isolated", false, Serve.isolated("vendor/three/three.module.js"));
        eq("a null path is not isolated", false, Serve.isolated(null));
        eq("name ok", "m.onnx", Serve.safeName("m.onnx"));
        eq("name slash", null, Serve.safeName("a/b"));
        eq("name dots", null, Serve.safeName(".."));
        eq("range a-b", "10,19", join(Serve.range("bytes=10-19", 100)));
        eq("range a-", "90,99", join(Serve.range("bytes=90-", 100)));
        eq("range -n", "95,99", join(Serve.range("bytes=-5", 100)));
        eq("range clamp", "50,99", join(Serve.range("bytes=50-500", 100)));
        eq("range past end", null, join(Serve.range("bytes=100-", 100)));
        eq("range multi", null, join(Serve.range("bytes=0-1,5-6", 100)));
        eq("range junk", null, join(Serve.range("bytes=x-y", 100)));
        eq("range none", null, join(Serve.range(null, 100)));
        eq("hex", "00ff10", Download.hex(new byte[]{0, (byte) 255, 16}));

        final byte[] body = "hello quickfilm".getBytes(StandardCharsets.UTF_8);
        String sha = Download.hex(java.security.MessageDigest.getInstance("SHA-256").digest(body));
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final String[] ua = {null};
        s.createContext("/f", ex -> { ua[0] = ex.getRequestHeaders().getFirst("User-Agent"); ex.sendResponseHeaders(200, body.length); try (OutputStream o = ex.getResponseBody()) { o.write(body); } });
        s.createContext("/missing", ex -> { ex.sendResponseHeaders(404, -1); ex.close(); });
        s.start();
        String base = "http://127.0.0.1:" + s.getAddress().getPort();
        File dir = Files.createTempDirectory("qf").toFile();
        final List<String> states = new ArrayList<>();
        Download.Callback cb = (st, d, t) -> states.add(st);

        File f1 = new File(dir, "ok.bin");
        Download.run(base + "/f", sha, f1, "QuickFilm/0.0", cb);
        eq("download done", "done", states.get(states.size() - 1));
        eq("download size", body.length, f1.length());
        eq("download user agent", "QuickFilm/0.0", ua[0]);
        ua[0] = null; states.clear();
        Download.run(base + "/f", sha, f1, "QuickFilm/0.0", cb);
        eq("present with right sha is skipped", null, ua[0]);
        eq("present state", "done", states.get(0));

        states.clear();
        File f2 = new File(dir, "bad.bin");
        Download.run(base + "/f", "00" + sha.substring(2), f2, "QuickFilm/0.0", cb);
        eq("bad sha state", "bad-sha", states.get(states.size() - 1));
        eq("bad sha leaves no file", false, f2.exists() || new File(dir, "bad.bin.part").exists());

        states.clear();
        Download.run(base + "/missing", sha, new File(dir, "m.bin"), "QuickFilm/0.0", cb);
        eq("404 state", "error:HTTP 404", states.get(states.size() - 1));
        states.clear();
        Download.run("http://127.0.0.1:1/x", sha, new File(dir, "n.bin"), "QuickFilm/0.0", cb);
        eq("refused is an error", true, states.get(states.size() - 1).startsWith("error:"));
        s.stop(0);
        System.out.println(pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }

    static String join(long[] r) { return r == null ? null : r[0] + "," + r[1]; }
}
