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

    /** What Android WebView does with an intercepted range response: skip to the range start, then read to the end. */
    static String webviewRead(byte[] file, long[] rg) throws Exception {
        java.io.InputStream in = Serve.rangeBody(new java.io.ByteArrayInputStream(file), rg);
        long left = rg[0]; while (left > 0) { long k = in.skip(left); if (k <= 0) break; left -= k; }
        StringBuilder b = new StringBuilder(); int c;
        while ((c = in.read()) >= 0) b.append(b.length() == 0 ? "" : ",").append(c);
        return b.toString();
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
        eq("path root", "films.html", Serve.cleanPath("/"));
        eq("path ok", "depth/depth.html", Serve.cleanPath("/depth/depth.html"));
        eq("path dotdot", null, Serve.cleanPath("/a/../b"));
        eq("path backslash", null, Serve.cleanPath("/a\\b"));
        eq("BACK on a page opened again goes from Record to its film", "https://appassets.local/write.html?id=f1a", Serve.up("https://appassets.local/record.html?key=intro&id=f1a#x"));
        eq("BACK on a page opened again goes from a film or the settings to the films", "https://appassets.local/films.html https://appassets.local/films.html", Serve.up("https://appassets.local/write.html?id=f1a") + " " + Serve.up("https://appassets.local/settings.html#prompts"));
        eq("BACK on the films page leaves the app", null, Serve.up("https://appassets.local/films.html"));
        eq("BACK with no page known leaves the app", null, Serve.up(""));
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
        // Android WebView applies the Range itself to the stream it is given (skips to its first byte; Chromium bug
        // 571186732). So a range body starts at byte 0 of the file and stops after the range's last byte.
        byte[] file = new byte[100]; for (int i = 0; i < 100; i++) file[i] = (byte) i;
        eq("a range body read as WebView reads it (skip to the start, then read) gives exactly the asked bytes",
            "40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59", webviewRead(file, Serve.range("bytes=40-59", 100)));
        eq("a range to the end read as WebView reads it gives the file's end", "97,98,99", webviewRead(file, Serve.range("bytes=97-", 100)));
        eq("a range body tells WebView how much it holds from its start (the range check uses it)", 60,
            Serve.rangeBody(new java.io.ByteArrayInputStream(file), Serve.range("bytes=40-59", 100)).available());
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

        // Films and the export for the desktop.
        eq("a film id made by film.js is accepted", "f1abc-2", Films.safeId("f1abc-2"));
        eq("a film id with a slash is refused", null, Films.safeId("a/b"));
        eq("a film id with capitals is refused", null, Films.safeId("Abc"));
        eq("an empty film id is refused", null, Films.safeId(""));
        eq("a title with Polish letters is a good folder", "Żółw i ćma", Films.safeFolder("Żółw i ćma"));
        eq("a folder with a slash is refused", null, Films.safeFolder("a/b"));
        eq("a folder with a colon is refused", null, Films.safeFolder("a:b"));
        eq("a folder of two dots is refused", null, Films.safeFolder(".."));
        eq("a folder ending in a dot is refused", null, Films.safeFolder("Film."));
        eq("only the desktop's three names are exported", true, Films.exportName("narration.txt") && Films.exportName("script_intro.txt") && Films.exportName("script_outro.txt") && !Films.exportName("film.yaml"));
        File root = Files.createTempDirectory("qffilms").toFile();
        String pl = "ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ";
        String json = "{\"title\":\"" + pl + "\"}";
        eq("a saved film is in films", true, Films.save(root, "f1", json).endsWith("films" + File.separator + "f1.json"));
        eq("a saved film loads back with its Polish letters", json, Films.load(root, "f1"));
        eq("the film file is UTF-8", pl.getBytes(StandardCharsets.UTF_8).length + 12, new File(root, "films/f1.json").length());
        eq("a film that is not there loads as empty", "", Films.load(root, "f9"));
        // 0.63: a full phone (/dev/full: every write says "No space left on device")
        if (new File("/dev/full").exists()) {
            Files.createSymbolicLink(new File(root, "films/f1.json.part").toPath(), new File("/dev/full").toPath());
            eq("a phone without room says so in words", "error:the phone is full", Films.save(root, "f1", json + " "));
            eq("and the film saved before is still whole", json, Films.load(root, "f1"));
            new File(root, "films/f1.json.part").delete();
        }
        eq("loading a bad id is an error", "error:bad id", Films.load(root, "../x"));
        Films.save(root, "f0", "{}");
        eq("the list holds every saved film, sorted", "[\"f0\",\"f1\"]", Films.list(root));
        eq("removing a film says ok", "ok", Films.remove(root, "f0"));
        eq("a removed film is gone from the list", "[\"f1\"]", Films.list(root));
        eq("an empty root lists no films", "[]", Films.list(new File(root, "nothing")));
        String where = Films.exportFile(root, "Żółw", "narration.txt", pl + "\n\n-\n");
        eq("an export goes to export/<folder>", new File(new File(root, "export"), "Żółw").getPath(), where);
        eq("an exported file keeps Polish letters as UTF-8 bytes", pl + "\n\n-\n", new String(Files.readAllBytes(new File(where, "narration.txt").toPath()), StandardCharsets.UTF_8));
        eq("an exported file has no byte order mark", (byte) 0xC4, Files.readAllBytes(new File(where, "narration.txt").toPath())[0]);
        Films.exportFile(root, "Żółw", "script_intro.txt", "Hello\n");
        eq("an empty export text removes an old file", true, Films.exportFile(root, "Żółw", "script_intro.txt", "").equals(where) && !new File(where, "script_intro.txt").exists());
        eq("an export of another name is refused", "error:bad file name", Films.exportFile(root, "Żółw", "film.yaml", "x"));
        eq("an export to a bad folder is refused", "error:bad folder", Films.exportFile(root, "../x", "narration.txt", "x"));
        eq("the export folder's name on disk keeps its Polish letters", "Żółw", new File(root, "export").list()[0]);
        eq("no .part file is left behind", false, new File(where, "narration.txt.part").exists());

        eq("a decoder that only flips the picture upside down (the usual SurfaceTexture matrix) has not turned it", false,
            Cut.decoderTurned(new float[] { 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1 }));
        eq("a decoder that turned the picture 90 degrees is noticed (its matrix swaps the axes)", true,
            Cut.decoderTurned(new float[] { 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 }));
        eq("a decoder that turned the picture 270 degrees is noticed", true,
            Cut.decoderTurned(new float[] { 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1 }));

        // Captions (plan §7): his words, word for word, laid on the speech in his take.
        eq("a script becomes one caption per sentence, a sentence over seven words split evenly",
            "[Hello there., This is a much longer sentence that, has more than seven words in it!, End]",
            Captions.lines("Hello there.  This is a much longer sentence that\nhas more than seven words in it! End"));
        eq("captions keep his words and Polish letters exactly", "[Zażółć gęślą jaźń.]", Captions.lines(" Zażółć gęślą  jaźń. "));
        eq("an empty script gives no captions", "[]", Captions.lines("  "));
        short[] pcm = new short[4 * 48000]; // 1 s quiet, 1 s speech, 0.5 s pause, 1 s speech, 0.5 s quiet
        for (int i = 0; i < pcm.length; i++) {
            double t = i / 48000.0; boolean on = (t >= 1 && t < 2) || (t >= 2.5 && t < 3.5);
            pcm[i] = (short) (on ? 8000 * Math.sin(2 * Math.PI * 220 * t) : ((i * 7919) % 21) - 10);
        }
        boolean[] sp = Captions.speech(pcm, 48000);
        eq("speech is found where the take is loud and not in the pause", "false true false true false",
            (sp[49] + " " + sp[50] + " " + sp[110] + " " + sp[125] + " " + sp[180]));
        eq("a silent take has no speech", null, Captions.speech(new short[48000], 48000));
        eq("two lines land on the two runs of speech, the pause between them is a gap, the first is held 0.3 s past its words",
            "[22-55 aaaa bbbb., 58-91 cccc dddd.]",
            Captions.place(Captions.lines("aaaa bbbb. cccc dddd."), sp, 96));
        eq("with no speech found the lines share the whole section, each shown 0.1 s before its share", "[0-46 one., 46-96 two.]",
            Captions.place(Captions.lines("one. two."), null, 96));
        List<Captions.Cap> cs = Captions.place(Captions.lines("aaaa bbbb. cccc dddd."), sp, 96);
        eq("a caption fades in, is full in its middle, fades out", "0.1 1.0 0.1",
            String.format(java.util.Locale.ROOT, "%.1f %.1f %.1f", Captions.alpha(cs.get(0), 22), Captions.alpha(cs.get(0), 38), Captions.alpha(cs.get(0), 54)));
        eq("no caption before the first words", null, Captions.at(cs, 10));

        // Slides (0.14): step pictures saved by the page, shown by Maker on his speech.
        File sroot = Files.createTempDirectory("qfslides").toFile();
        eq("a slide step's name is a file in the section's slide folder",
            new File(sroot, "films/f1/s1a/slide/step3.png").getPath(), String.valueOf(Slides.file(sroot, "films/f1/s1a/slide/step3.png")));
        eq("slide.json is a slide file", true, Slides.file(sroot, "films/f1/intro/slide/slide.json") != null);
        eq("a name leaving the films folder is refused", null, Slides.file(sroot, "films/../x/slide/step0.png"));
        eq("a step past the last one allowed, a step with a leading zero and any other file are refused", "null null null null",
            Slides.file(sroot, "films/f1/s1/slide/step12.png") + " " + Slides.file(sroot, "films/f1/s1/slide/step01.png") + " "
            + Slides.file(sroot, "films/f1/s1/slide/take1.wav") + " " + Slides.file(sroot, "films/f1/s1/take1.png"));
        byte[] png = { (byte) 0x89, 'P', 'N', 'G' };
        for (int k = 0; k < 4; k++) Slides.save(sroot, "films/f1/s1/slide/step" + k + ".png", png);
        String sj = Slides.save(sroot, "films/f1/s1/slide/slide.json", "{\"kind\":\"points\",\"steps\":4,\"texts\":[\"\",\"Jeden\",\"Dwa\",\"Trzy ąę\"]}".getBytes(StandardCharsets.UTF_8));
        eq("a saved slide.json is in the section's slide folder", true, sj.endsWith("films" + File.separator + "f1" + File.separator + "s1" + File.separator + "slide" + File.separator + "slide.json"));
        File sec = Takes.dir(sroot, "f1", "s1");
        eq("a saved slide is read with its steps' texts, Polish letters kept", "points 4 steps [, Jeden, Dwa, Trzy ąę] 4", Slides.read(sec) + " " + Slides.read(sec).pngs.size());
        Slides.save(sroot, "films/f1/s1/slide/slide.json", "{\"kind\":\"points\",\"steps\":2,\"texts\":[\"\",\"Jeden\"]}".getBytes(StandardCharsets.UTF_8));
        eq("a slide saved again with fewer steps loses the older steps past its count", "false true",
            new File(sec, "slide/step2.png").exists() + " " + new File(sec, "slide/step1.png").exists());
        eq("a slide.json that is not {kind, steps, texts} is refused", true,
            Slides.save(sroot, "films/f1/s1/slide/slide.json", "{\"steps\":3,\"texts\":[\"a\"]}".getBytes(StandardCharsets.UTF_8)).startsWith("error:"));
        new File(sec, "slide/step1.png").delete();
        eq("a slide with a step picture missing is not used (the section is a text card)", null, Slides.read(sec));
        eq("an empty slide.json removes the slide", "removed false",
            Slides.save(sroot, "films/f1/s1/slide/slide.json", new byte[0]) + " " + new File(sec, "slide").exists());
        Slides.save(sroot, "films/f1/s2/slide/step0.png", png);
        Slides.save(sroot, "films/f1/s2/slide/slide.json", "{\"kind\":\"code\",\"steps\":1,\"texts\":[\"Najpierw x. Potem y.\"],\"columns\":true,\"parts\":[\"Najpierw x.\",\"Potem y.\"]}".getBytes(StandardCharsets.UTF_8));
        Slides.Info bd = Slides.read(Takes.dir(sroot, "f1", "s2"));
        eq("slide.json of a code board is read with its columns and his two parts", "true [Najpierw x., Potem y.] 1", bd == null ? "null" : bd.columns + " " + bd.parts + " " + bd.pngs.size());
        eq("a board's parts are two texts or none: anything else is refused", true,
            Slides.save(sroot, "films/f1/s2/slide/slide.json", "{\"kind\":\"code\",\"steps\":1,\"texts\":[\"a\"],\"columns\":true,\"parts\":[\"a\"]}".getBytes(StandardCharsets.UTF_8)).startsWith("error:"));
        eq("a slide without columns is not a board and has no parts", "false []", Slides.parse("{\"kind\":\"points\",\"steps\":1,\"texts\":[\"a\"]}").columns + " " + Slides.parse("{\"kind\":\"points\",\"steps\":1,\"texts\":[\"a\"]}").parts);
        eq("a section without a slide folder has no slide", null, Slides.read(Takes.dir(sroot, "f1", "s9")));

        List<String> st = new ArrayList<>(); st.add(""); st.add("aaaa"); st.add("bbbb");
        eq("step 0 is at the section's start and each next step 0.1 s before its letters' share of the speech", "[0, 26, 60]",
            java.util.Arrays.toString(Slides.starts(st, sp, 96)));
        eq("with no speech found the steps share the whole section by letters", "[0, 10, 50]",
            java.util.Arrays.toString(Slides.starts(st, null, 96)));
        List<String> many = new ArrayList<>(); for (int k = 0; k < 6; k++) many.add("x");
        eq("steps stay at least one crossfade apart and inside a short section", "[0, 10, 20, 23, 23, 23]",
            java.util.Arrays.toString(Slides.starts(many, null, 24)));
        int[] s3 = Slides.starts(st, sp, 96);
        eq("the step shown is the last one that has started", "0 0 1 1 2", Slides.stepAt(s3, 0) + " " + Slides.stepAt(s3, 25) + " " + Slides.stepAt(s3, 26) + " " + Slides.stepAt(s3, 59) + " " + Slides.stepAt(s3, 95));
        eq("a step fades in over 0.4 s and then stays", "1.0 0.1 0.5 1.0 1.0",
            String.format(java.util.Locale.ROOT, "%.1f %.1f %.1f %.1f %.1f", Slides.alpha(s3, 0, 3), Slides.alpha(s3, 1, 26), Slides.alpha(s3, 1, 30), Slides.alpha(s3, 1, 35), Slides.alpha(s3, 2, 90)));

        System.out.println(pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }

    static String join(long[] r) { return r == null ? null : r[0] + "," + r[1]; }
}
