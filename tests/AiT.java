package pl.quickfilm;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** PC tests for Gemini (request, answer, 429) and Prompts (his version wins). Never touches the internet: a local server on 127.0.0.1. */
public class AiT {
    static int pass = 0, fail = 0;
    static void eq(String name, Object want, Object got) {
        if (String.valueOf(want).equals(String.valueOf(got))) pass++; else { fail++; System.out.println("FAIL " + name + ": want " + want + " got " + got); }
    }
    static void yes(String name, boolean c) { eq(name, true, c); }

    static final String SCHEMA = "{\"type\":\"object\",\"properties\":{\"task\":{\"type\":\"string\",\"enum\":[\"write\"]},\"changed\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"type\":{\"type\":\"string\"}}}}},\"required\":[\"task\",\"changed\"]}";

    static String thrown(java.util.concurrent.Callable<Object> c) {
        try { c.call(); return "none"; } catch (Gemini.Limit e) { return "Limit:" + e.getMessage(); } catch (Exception e) { return e.getClass().getSimpleName() + ":" + e.getMessage(); }
    }

    public static void main(String[] a) throws Exception {
        // ---- request building ----
        String req = Gemini.taskRequest("PROMPT \"A\"\nline", "FORMAT: json\nTARGET: 88 words\nżółć", SCHEMA);
        yes("request asks for JSON", req.contains("\"responseMimeType\":\"application/json\""));
        yes("request carries the schema with types in capitals", req.contains("\"responseSchema\":{\"type\":\"OBJECT\"") && req.contains("\"changed\":{\"type\":\"ARRAY\"") && !req.contains("\"type\":\"object\""));
        yes("a property called type keeps its name, its type is capitals", req.contains("\"type\":{\"type\":\"STRING\"}"));
        yes("enum values are not changed", req.contains("\"enum\":[\"write\"]"));
        yes("prompt quotes and line breaks are escaped", req.contains("PROMPT \\\"A\\\"\\nline"));
        yes("his text and the INPUT block are in the request, Polish letters kept", req.contains("TARGET: 88 words\\nżółć") && req.contains("## INPUT"));
        yes("the request is valid JSON", Json.obj(Json.parse(req)) != null);
        eq("the request text is prompt, INPUT heading, input", "PROMPT \"A\"\nline\n\n## INPUT (filled in; answer as FORMAT: json)\n\nFORMAT: json\nTARGET: 88 words\nżółć", partText(req));
        eq("a text that is too long is refused", "IllegalArgumentException:too long", thrown(() -> Gemini.taskRequest(new String(new char[Gemini.MAX_TEXT]).replace('\0', 'x'), "y", SCHEMA)));
        eq("the model name goes into the address", "https://h/m/x-1.5:generateContent", Gemini.endpoint("https://h/m/", "x-1.5"));
        eq("a model name with models/ in front is accepted", "gemini-x", Gemini.cleanModel(" models/gemini-x "));
        eq("a model name that would change the address falls back to the default", Gemini.DEFAULT_MODEL, Gemini.cleanModel("a/b?key=1"));
        eq("an empty model name falls back to the default", Gemini.DEFAULT_MODEL, Gemini.cleanModel(""));
        eq("the default model is gemini-3.5-flash, on his word 'Just use a better model then'", "gemini-3.5-flash", Gemini.DEFAULT_MODEL);
        eq("a stored gemini-3.5-flash-lite is the old default and reads as the new one", "gemini-3.5-flash", Gemini.storedModel("gemini-3.5-flash-lite"));
        eq("nothing stored reads as the default", "gemini-3.5-flash", Gemini.storedModel(null));
        eq("another stored model is kept", "gemini-2.5-pro", Gemini.storedModel("gemini-2.5-pro"));

        // ---- the key: masked to the page, kept when the page sends the mask back ----
        String k = "AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345";
        yes("the masked key hides the middle", !Gemini.mask(k).contains("BCDEFGH") && Gemini.mask(k).startsWith("AIza") && Gemini.mask(k).endsWith("2345"));
        yes("a short key is masked completely", !Gemini.mask("abc123").contains("abc"));
        eq("no key, no mask", "", Gemini.mask(""));
        eq("the mask sent back keeps the stored key", k, Gemini.keyToStore(Gemini.mask(k), k));
        eq("an empty field keeps the stored key", k, Gemini.keyToStore("  ", k));
        eq("a new key replaces it (spaces trimmed)", "NEWKEY", Gemini.keyToStore(" NEWKEY ", k));

        // ---- reading answers ----
        String good = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"task\\\":\\\"write\\\",\\\"changed\\\":[]}\"}]}}]}";
        eq("the model's text is taken from the answer", "{\"task\":\"write\",\"changed\":[]}", Gemini.replyText(200, good, "m"));
        eq("the answer JSON is accepted", "{\"task\":\"write\",\"changed\":[]}", Gemini.parseAnswer("{\"task\":\"write\",\"changed\":[]}"));
        eq("fences around the JSON are removed", "{\"changed\":[]}", Gemini.parseAnswer("```json\n{\"changed\":[]}\n```"));
        eq("text that is not JSON is refused", "GeminiException:Gemini's answer could not be read", thrown(() -> Gemini.parseAnswer("Sure, here you go")));
        eq("JSON without the changed list is refused", "GeminiException:Gemini's answer has no list of what it changed", thrown(() -> Gemini.parseAnswer("{\"task\":\"write\"}")));
        eq("HTTP 429 is the free limit", "Limit:Gemini's free limit is reached for now. Try again later.", thrown(() -> Gemini.replyText(429, "{\"error\":{\"message\":\"quota\",\"status\":\"RESOURCE_EXHAUSTED\"}}", "m")));
        eq("RESOURCE_EXHAUSTED without 429 is the free limit too", "Limit:Gemini's free limit is reached for now. Try again later.", thrown(() -> Gemini.replyText(200, "{\"error\":{\"status\":\"RESOURCE_EXHAUSTED\"}}", "m")));
        eq("HTTP 403 says the key was not accepted", "GeminiException:Gemini did not accept the key: bad", thrown(() -> Gemini.replyText(403, "{\"error\":{\"message\":\"bad\"}}", "m")));
        eq("HTTP 404 names the model", "GeminiException:Gemini does not know the model zzz. Check the model name in Settings.", thrown(() -> Gemini.replyText(404, "{}", "zzz")));
        eq("an answer with no text says so", "GeminiException:Gemini returned no text", thrown(() -> Gemini.replyText(200, "{\"candidates\":[]}", "m")));
        eq("a blocked prompt says why", "GeminiException:Gemini declined to read this (SAFETY)", thrown(() -> Gemini.replyText(200, "{\"promptFeedback\":{\"blockReason\":\"SAFETY\"}}", "m")));

        // ---- the call itself, against a local server ----
        final String[] seen = new String[4]; // header key, path, query, body
        final int[] status = {200}; final String[] reply = {good}; final int[] busy = {0}, calls = {0}; final String[] slow = {""}, limit = {""};
        HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        srv.createContext("/", ex -> {
            seen[0] = ex.getRequestHeaders().getFirst("x-goog-api-key"); seen[1] = ex.getRequestURI().getPath(); seen[2] = ex.getRequestURI().getQuery();
            seen[3] = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            calls[0]++;
            if (!slow[0].isEmpty() && seen[1].contains(slow[0])) { try { Thread.sleep(600); } catch (InterruptedException x) { } }
            if (!limit[0].isEmpty() && seen[1].contains(limit[0])) { byte[] l = "{\"error\":{\"code\":429,\"message\":\"Quota\",\"status\":\"RESOURCE_EXHAUSTED\"}}".getBytes(StandardCharsets.UTF_8); ex.sendResponseHeaders(429, l.length); try (OutputStream o = ex.getResponseBody()) { o.write(l); } return; }
            boolean b503 = busy[0] > 0; if (b503) busy[0]--;
            byte[] b = (b503 ? "{\"error\":{\"code\":503,\"message\":\"This model is currently experiencing high demand.\",\"status\":\"UNAVAILABLE\"}}" : reply[0]).getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(b503 ? 503 : status[0], b.length); try (OutputStream o = ex.getResponseBody()) { o.write(b); }
        });
        srv.setExecutor(java.util.concurrent.Executors.newCachedThreadPool(r -> { Thread t = new Thread(r); t.setDaemon(true); return t; }));
        srv.start();
        String base = "http://127.0.0.1:" + srv.getAddress().getPort() + "/v1beta/models/";
        try {
            eq("ask returns the model's text", "{\"task\":\"write\",\"changed\":[]}", Gemini.ask(base, "SECRETKEY", "my-model", req, "QuickFilmTest"));
            eq("the key travels in the x-goog-api-key header", "SECRETKEY", seen[0]);
            eq("the address has the model and no key", "/v1beta/models/my-model:generateContent null", seen[1] + " " + seen[2]);
            yes("the body is the request", req.equals(seen[3]));
            // 0.57 (his ask): a busy or silent model -> gemini-3.5-flash-lite is asked once, and the answer says which one it was.
            // Before, a 503 was asked again twice: on 2026-12-23 that got no answer in 9 repeats and used up the 5 requests a minute.
            final String text = "{\"task\":\"write\",\"changed\":[]}";
            final java.util.List<String> notes = new java.util.ArrayList<>();
            calls[0] = 0;
            Gemini.Reply r0 = Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", notes::add);
            eq("the model answers: one request, no other model asked, and it is named", text + "|gemini-3.5-flash|1|Answered by gemini-3.5-flash.|[]", r0.text + "|" + r0.model + "|" + calls[0] + "|" + r0.by + "|" + notes);
            reply[0] = good.substring(0, good.length() - 1) + ",\"modelVersion\":\"gemini-3.6-flash\"}";
            eq("Google answers with another model than the one asked: the one that wrote it is named", "Answered by gemini-3.6-flash (asked as gemini-3.5-flash).", Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null).by);
            reply[0] = good;
            busy[0] = 1; calls[0] = 0;
            Gemini.Reply r1 = Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", notes::add);
            eq("Flash busy (503): Lite is asked once, straight away, with the same request, and the answer says so", text + "|gemini-3.5-flash-lite|2|/v1beta/models/gemini-3.5-flash-lite:generateContent|true",
                r1.text + "|" + r1.model + "|" + calls[0] + "|" + seen[1] + "|" + req.equals(seen[3]));
            eq("the sentence names both models", "gemini-3.5-flash was busy. Answered by gemini-3.5-flash-lite.", r1.by);
            eq("while Lite is asked, he is told", "[gemini-3.5-flash was busy. Asking gemini-3.5-flash-lite...]", String.valueOf(notes));
            busy[0] = 2; calls[0] = 0;
            eq("both busy: two requests in all, never a third, and both are named", "Busy:gemini-3.5-flash was busy and gemini-3.5-flash-lite is busy too. Try again later. 2", thrown(() -> Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null)) + " " + calls[0]);
            busy[0] = 1; calls[0] = 0;
            eq("Lite itself busy: there is no lighter one to ask", "Busy 1", thrown(() -> Gemini.askEither(base, "K", "gemini-3.5-flash-lite", req, "t", null)).split(":")[0] + " " + calls[0]);
            Gemini.READ_MS = 200; slow[0] = "gemini-3.5-flash:"; calls[0] = 0; busy[0] = 0;
            Gemini.Reply r2 = Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null);
            eq("Flash gives no answer in time: Lite is asked once", "gemini-3.5-flash-lite|gemini-3.5-flash gave no answer in time. Answered by gemini-3.5-flash-lite.|2", r2.model + "|" + r2.by + "|" + calls[0]);
            slow[0] = "gemini"; calls[0] = 0;
            eq("neither answers in time: said so, not \"No internet\"", "Busy:gemini-3.5-flash gave no answer in time and gemini-3.5-flash-lite gave none either. Try again later. 2", thrown(() -> Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null)) + " " + calls[0]);
            slow[0] = ""; Gemini.READ_MS = 5000;
            limit[0] = "gemini-3.5-flash:"; calls[0] = 0;
            Gemini.Reply r3 = Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null);
            eq("Flash's free limit is reached: Lite has its own count and is asked once", "gemini-3.5-flash-lite|gemini-3.5-flash's free limit is reached. Answered by gemini-3.5-flash-lite.|2", r3.model + "|" + r3.by + "|" + calls[0]);
            limit[0] = "gemini"; calls[0] = 0;
            eq("both free limits reached: said so", "Limit:The free limit is reached for gemini-3.5-flash and gemini-3.5-flash-lite. Try again later. 2", thrown(() -> Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null)) + " " + calls[0]);
            // 0.65: "Fill it for me" asks Lite first, his model second.
            limit[0] = ""; busy[0] = 1; calls[0] = 0;
            Gemini.Reply r4 = Gemini.askBoth(base, "K", Gemini.LITE, "gemini-3.5-flash", req, "t", null);
            eq("Fill it for me: Lite is busy, his own model is asked once", "gemini-3.5-flash|gemini-3.5-flash-lite was busy. Answered by gemini-3.5-flash.|2", r4.model + "|" + r4.by + "|" + calls[0]);
            calls[0] = 0;
            eq("Lite answers: his model is not asked", "gemini-3.5-flash-lite 1", Gemini.askBoth(base, "K", Gemini.LITE, "gemini-3.5-flash", req, "t", null).model + " " + calls[0]);
            status[0] = 429; reply[0] = "{\"error\":{\"code\":429,\"message\":\"Quota\",\"status\":\"RESOURCE_EXHAUSTED\"}}";
            eq("a 429 from the server becomes the free-limit message", "Limit:Gemini's free limit is reached for now. Try again later.", thrown(() -> Gemini.ask(base, "K", "m", req, "t")));
            status[0] = 403; reply[0] = "{\"error\":{\"message\":\"API key not valid\"}}";
            eq("a 403 from the server says the key was not accepted", "GeminiException:Gemini did not accept the key: API key not valid", thrown(() -> Gemini.ask(base, "K", "m", req, "t")));
            calls[0] = 0; thrown(() -> Gemini.askEither(base, "K", "gemini-3.5-flash", req, "t", null));
            eq("a refused key is not tried again on Lite", 1, calls[0]);
        } finally { srv.stop(0); }
        eq("no server: an IOException, the app says it is offline", "IOException", thrown(() -> Gemini.ask("http://127.0.0.1:1/", "K", "m", req, "t")).split(":")[0].replace("ConnectException", "IOException"));

        // ---- prompts: his version wins, restoring brings the APK's back ----
        File dir = Files.createTempDirectory("qf-prompts").toFile();
        Prompts.Apk apk = n -> "APK copy of " + n;
        eq("with no version of his, the APK's copy", "APK copy of write.md", Prompts.get(dir, "write.md", apk));
        eq("not overridden at first", false, Prompts.overridden(dir, "write.md"));
        Prompts.save(dir, "write.md", "My own write prompt, zażółć\nline 2");
        eq("his saved version wins", "My own write prompt, zażółć\nline 2", Prompts.get(dir, "write.md", apk));
        eq("it is marked as his", true, Prompts.overridden(dir, "write.md"));
        eq("the other prompts are still the APK's", "APK copy of cut.md", Prompts.get(dir, "cut.md", apk));
        eq("his version is stored in filesDir/prompts/<name>", true, new File(new File(dir, "prompts"), "write.md").isFile());
        Prompts.save(dir, "write.md", "Second version");
        eq("saving again replaces it", "Second version", Prompts.get(dir, "write.md", apk));
        Prompts.reset(dir, "write.md");
        eq("Restore original brings the APK's copy back", "APK copy of write.md", Prompts.get(dir, "write.md", apk));
        eq("and deletes his file", false, new File(new File(dir, "prompts"), "write.md").exists());
        Prompts.reset(dir, "write.md");
        eq("restoring twice is harmless", "APK copy of write.md", Prompts.get(dir, "write.md", apk));
        eq("an empty prompt is refused and nothing is stored", "IOException:the prompt is empty; use Restore original instead", thrown(() -> { Prompts.save(dir, "cut.md", "  \n"); return null; }));
        eq("so the APK's copy stays", "APK copy of cut.md", Prompts.get(dir, "cut.md", apk));
        eq("a name outside the five is refused", "IOException:no such prompt: ../x.md", thrown(() -> { Prompts.save(dir, "../x.md", "a"); return null; }));
        eq("task names map to files", "write.md cut.md null null", Prompts.fileName("write") + " " + Prompts.fileName("cut.md") + " " + Prompts.fileName("../x") + " " + Prompts.fileName(null));
        eq("the eight prompts (0.40: scene.md for the Slides button, 0.65: fill.md for Fill it for me, 0.75: notes.md for the YouTube text)", "write.md,cut.md,evidence.md,columns.md,youtube.md,scene.md,fill.md,notes.md", String.join(",", Prompts.NAMES));
        eq("the Slides task maps to scene.md", "scene.md", Prompts.fileName("scene"));

        // ---- 0.17: Write and Cut answer exactly his sections, in a small schema ----
        String in = "FORMAT: json\nTARGET: 88 words\nSCRIPT ([intro] [1] … [outro]):\n[intro]\nHi there.\n\n[1]\nFirst point.\nSecond line.\n\n[2]\nThird point.\n\n[outro]\nBye.";
        eq("his section ids are read from the INPUT in order", "intro,1,2,outro", String.join(",", Gemini.sectionIds(in)));
        eq("his text of a section is read from the INPUT", "First point.\nSecond line.", Gemini.sectionTexts(in).get("1"));
        String ar = Gemini.appRequest("# cut\nRules.\n\n## INPUT\n\n```\nFORMAT: text\nTARGET:\n```\n", in);
        java.util.Map<String, Object> sch = Json.obj(Json.obj(Json.obj(Json.parse(ar)).get("generationConfig")).get("responseSchema"));
        java.util.Map<String, Object> secSch = Json.obj(Json.obj(sch.get("properties")).get("sections"));
        eq("the schema's sections are his ids and no others", "[intro, 1, 2, outro]", String.valueOf(Json.obj(secSch.get("properties")).keySet()));
        eq("every one of his sections is required", "[intro, 1, 2, outro]", String.valueOf(secSch.get("required")));
        eq("and they come back in his order", "[intro, 1, 2, outro]", String.valueOf(secSch.get("propertyOrdering")));
        eq("a change is only where, what, was and why", "[where, what, was, why]", String.valueOf(Json.obj(Json.obj(Json.obj(Json.obj(sch.get("properties")).get("changed")).get("items")).get("properties")).keySet()));
        yes("the prompt's own INPUT template is not sent, the filled one is", partText(ar).startsWith("# cut\nRules.\n\n## INPUT (filled in") && !partText(ar).contains("FORMAT: text"));
        String packSchema = new String(Files.readAllBytes(new File("prompts/answer.schema.json").toPath()), StandardCharsets.UTF_8);
        String cutMd = new String(Files.readAllBytes(new File("prompts/cut.md").toPath()), StandardCharsets.UTF_8);
        int before = Gemini.taskRequest(cutMd, in, packSchema).length(), after = Gemini.appRequest(cutMd, in).length();
        System.out.println("  request characters for a 4-section cut: pack schema " + before + ", app schema " + after);
        yes("the app's request is at least a third smaller than with the pack's schema", after * 3 < before * 2);
        eq("a text with no section markers is refused", "IllegalArgumentException:no sections in the input", thrown(() -> Gemini.appRequest("p", "FORMAT: json\nno markers")));
        String ans = Gemini.appAnswer("{\"changed\":[{\"where\":\"1\",\"what\":\"cut\",\"was\":\"Second line.\",\"why\":\"repeat\"}],\"sections\":{\"outro\":\"Bye.\",\"intro\":\"Hi.\",\"1\":\"First point.\",\"2\":\"Third point.\"}}", in);
        eq("the answer's sections become a list in his order", "intro:Hi.|1:First point.|2:Third point.|outro:Bye.", idsTexts(ans));
        eq("his list of changes is passed on", "1 cut", changesOf(ans));
        String empty = Gemini.appAnswer("{\"changed\":[],\"sections\":{\"intro\":\"Hi.\",\"1\":\"-\",\"2\":\" \",\"outro\":\"Bye.\"}}", in);
        eq("a section Gemini emptied keeps his text", "intro:Hi.|1:First point.\nSecond line.|2:Third point.|outro:Bye.", idsTexts(empty));
        eq("and the list of changes says so, once per section", "1 kept,2 kept", changesOf(empty));
        String missing = Gemini.appAnswer("{\"changed\":[],\"sections\":{\"intro\":\"Hi.\",\"1\":\"New one.\",\"outro\":\"Bye.\",\"3\":\"Extra.\"}}", in);
        eq("a section Gemini left out keeps his text and one it made up is dropped", "intro:Hi.|1:New one.|2:Third point.|outro:Bye.", idsTexts(missing));
        eq("both are listed", "2 kept,3 dropped", changesOf(missing));
        eq("an answer without sections is refused", "GeminiException:Gemini's answer has no sections", thrown(() -> Gemini.appAnswer("{\"changed\":[]}", in)));

        // ---- 0.45: Write answers a free list of sections (intro, then as many as his points, then outro); Cut keeps his ids ----
        String wr = Gemini.writeRequest("# write\nRules.\n\n## INPUT\n\n```\nFORMAT: text\n```\n", in);
        java.util.Map<String, Object> wsch = Json.obj(Json.obj(Json.obj(Json.parse(wr)).get("generationConfig")).get("responseSchema"));
        java.util.Map<String, Object> wsec = Json.obj(Json.obj(wsch.get("properties")).get("sections"));
        eq("Write's sections are a list of id and text, not his ids as keys", "ARRAY [id, text]", wsec.get("type") + " " + Json.obj(Json.obj(wsec.get("items")).get("properties")).keySet());
        eq("Write's request still needs his section markers", "IllegalArgumentException:no sections in the input", thrown(() -> Gemini.writeRequest("p", "FORMAT: json\nno markers")));
        String split = Gemini.writeAnswer("{\"changed\":[],\"sections\":[{\"id\":\"intro\",\"text\":\"Hi.\"},{\"id\":\"1\",\"text\":\"First point.\"},"
                + "{\"id\":\"2\",\"text\":\"Second line.\"},{\"id\":\"3\",\"text\":\"Third point.\"},{\"id\":\"outro\",\"text\":\"Bye.\"}]}", in);
        eq("Write may split one of his sections into two: the new section is kept, not dropped", "intro:Hi.|1:First point.|2:Second line.|3:Third point.|outro:Bye.", idsTexts(split));
        String renum = Gemini.writeAnswer("{\"changed\":[],\"sections\":[{\"id\":\"outro\",\"text\":\"Bye.\"},{\"id\":\"1a\",\"text\":\"A.\"},{\"id\":\"x\",\"text\":\"-\"},"
                + "{\"id\":\"7\",\"text\":\"B.\"},{\"id\":\"intro\",\"text\":\"Hi.\"}]}", in);
        eq("Write's middle sections are numbered again 1..n in the order given, intro first, outro last, an empty one left out", "intro:Hi.|1:A.|2:B.|outro:Bye.", idsTexts(renum));
        eq("the left-out empty section is listed", "x dropped", changesOf(renum));
        String noIntro = Gemini.writeAnswer("{\"changed\":[],\"sections\":[{\"id\":\"1\",\"text\":\"A.\"}]}", in);
        eq("an intro or outro Write left out keeps his text", "intro:Hi there.|1:A.|outro:Bye.", idsTexts(noIntro));
        eq("a Write answer with no middle section is refused", "GeminiException:Gemini's answer has no middle sections", thrown(() -> Gemini.writeAnswer("{\"changed\":[],\"sections\":[{\"id\":\"intro\",\"text\":\"Hi.\"}]}", in)));

        // ---- 0.65: Fill it for me: the page's blanks, his text and the answer's shape; the answer is an object ----
        String fr = Gemini.fillRequest("# Fill\nRules.\n", "{\"input\":\"PICTURE: Bars.\\nTEXT:\\nŻółw \\\"4\\\"\",\"schema\":\"{\\\"type\\\":\\\"OBJECT\\\",\\\"properties\\\":{\\\"title\\\":{\\\"type\\\":\\\"STRING\\\"}}}\"}");
        eq("the fill request is the prompt, then the blanks and his text word for word", "# Fill\nRules.\n\n## Now this one\n\nPICTURE: Bars.\nTEXT:\nŻółw \"4\"", partText(fr));
        eq("and the answer's shape is the page's", "[title]", String.valueOf(Json.obj(Json.obj(Json.obj(Json.obj(Json.parse(fr)).get("generationConfig")).get("responseSchema")).get("properties")).keySet()));
        eq("a fill request without blanks or with a broken shape is refused", "IllegalArgumentException:no blanks to fill|IllegalArgumentException:no blanks to fill", thrown(() -> Gemini.fillRequest("p", "x")) + "|" + thrown(() -> Gemini.fillRequest("p", "{\"input\":\"a\",\"schema\":\"{\"}")));
        eq("a fill answer in fences is read", "{\"title\":\"A\"}", Gemini.fillAnswer("```json\n{\"title\":\"A\"}\n```"));
        eq("a fill answer that is no object is refused", "GeminiException:Gemini's answer could not be read", thrown(() -> Gemini.fillAnswer("[1]")));

        // ---- 0.20: the Code button. Gemini fills A, B and the cross word of one code slide from his section's text ----
        String cin = "FORMAT: json\nLENGTH: none\nNOTES: one slide.\nMY NARRATION OF THIS SLIDE (fixed, word for word):\nNajpierw pętla. Potem wektor.";
        String cr = Gemini.codeRequest("# columns\nRules.\n\n## INPUT\n\n```\nFORMAT: text\nLENGTH:\n```\n", cin);
        java.util.Map<String, Object> csch = Json.obj(Json.obj(Json.obj(Json.parse(cr)).get("generationConfig")).get("responseSchema"));
        eq("the code request's answer is only the changes, A, B and the cross word", "[changed, a, b, cross_word]", String.valueOf(Json.obj(csch.get("properties")).keySet()));
        eq("all four are required, in that order", "[changed, a, b, cross_word]|[changed, a, b, cross_word]", csch.get("required") + "|" + csch.get("propertyOrdering"));
        yes("the code request sends the columns prompt without its own INPUT template, then his filled one", partText(cr).startsWith("# columns\nRules.\n\n## INPUT (filled in") && partText(cr).contains("Najpierw pętla. Potem wektor.") && !partText(cr).contains("FORMAT: text"));
        String ca = Gemini.codeAnswer("```json\n{\"changed\":[{\"where\":\"A\",\"what\":\"added\",\"why\":\"no code given\"}],\"a\":\"for (i in x) {\\n  s <- s + i\\n}\",\"b\":\"sum(x)\",\"cross_word\":\"Potem\"}\n```");
        java.util.Map<String, Object> co = Json.obj(Json.parse(ca));
        eq("the code answer gives A, B and the cross word as the page reads them", "for (i in x) {\n  s <- s + i\n}|sum(x)|Potem", Json.str(co, "a") + "|" + Json.str(co, "b") + "|" + Json.str(co, "cross"));
        eq("the code answer passes on what Gemini says it changed", "A added", changesOf(ca));
        String longLine = Gemini.codeAnswer("{\"changed\":[],\"a\":\"a_very_long_line_of_code(x, y)\",\"b\":\"b\",\"cross_word\":\"Potem\"}");
        eq("a code line over 18 characters is passed on whole, never cut (the page names it)", "a_very_long_line_of_code(x, y)", Json.str(Json.obj(Json.parse(longLine)), "a"));
        eq("a code answer without B is refused", "GeminiException:Gemini's answer has no code for A and B", thrown(() -> Gemini.codeAnswer("{\"changed\":[],\"a\":\"x\",\"b\":\" \",\"cross_word\":\"Potem\"}")));
        eq("a code answer that is not JSON is refused", "GeminiException:Gemini's answer could not be read", thrown(() -> Gemini.codeAnswer("A: x")));

        // ---- 0.40: the Slides button. One request for the film: Gemini answers a scene spec for each middle section ----
        String sin = "FORMAT: json\nSECTIONS:\n[intro]\nHi.\n\n[1]\nNa 10 000 kobiet 20 ma.\n\n[2]\nDruga.\n\n[outro]\nBye.";
        String sr = Gemini.sceneRequest("# scene\nRules.\n\n## INPUT\n\n```\nFORMAT: text\n```\n", sin);
        java.util.Map<String, Object> ssch = Json.obj(Json.obj(Json.obj(Json.parse(sr)).get("generationConfig")).get("responseSchema"));
        java.util.Map<String, Object> ssec = Json.obj(Json.obj(ssch.get("properties")).get("sections"));
        // 0.45: the specs are a list with the section's id, not one copy of the spec per section: with his 9 sections the
        // live Gemini refused the old schema (HTTP 400 "too many states", 8 middle sections and up).
        eq("the Slides answer is a list of specs, one shape whatever the number of sections", "ARRAY", String.valueOf(ssec.get("type")));
        java.util.Map<String, Object> one = Json.obj(ssec.get("items"));
        eq("a spec names its section, the idea, the recipe and its steps, all required", "[id, idea, recipe, steps]", String.valueOf(one.get("required")));
        StringBuilder many = new StringBuilder("FORMAT: json\nSECTIONS:\n[intro]\nHi.");
        for (int i = 1; i <= 30; i++) many.append("\n\n[").append(i).append("]\nPoint ").append(i).append('.');
        int len9 = Gemini.sceneSchema(Gemini.middleIds(sin)).length(), len30 = Gemini.sceneSchema(Gemini.middleIds(many + "\n\n[outro]\nBye.")).length();
        eq("the schema is as long for 30 sections as for 2", len9, len30);
        yes("each spec's id is his section's number from the INPUT", partText(sr).contains("[1]") && String.valueOf(Json.obj(Json.obj(one.get("properties")).get("id")).get("description")).contains("[1]"));
        eq("the recipe is one of the closed list, or none (0.41: T08 a formula, 0.42: T11 said vs truth, 0.43: T12 people, 0.44: T10 a sequence in time, 0.73: T21-T24 pictures of things, 0.77: T25 side by side)", "[T02, T05, T07, T08, T10, T11, T12, T21, T22, T23, T24, T25, none]", String.valueOf(Json.obj(Json.obj(one.get("properties")).get("recipe")).get("enum")));
        eq("a T11 spec has what is said, who says it, the truth and its label as text fields", "STRING|STRING|STRING|STRING",
            Json.obj(Json.obj(one.get("properties")).get("said")).get("type") + "|" + Json.obj(Json.obj(one.get("properties")).get("said_by")).get("type") + "|"
            + Json.obj(Json.obj(one.get("properties")).get("truth")).get("type") + "|" + Json.obj(Json.obj(one.get("properties")).get("truth_by")).get("type"));
        java.util.Map<String, Object> props = Json.obj(one.get("properties")), th = Json.obj(Json.obj(props.get("things")).get("items"));
        eq("a thing of a picture is one of the drawings with its words", "[thing, label]|" + java.util.Arrays.asList(Gemini.THINGS), th.get("required") + "|" + Json.obj(Json.obj(th.get("properties")).get("thing")).get("enum"));
        yes("the ends and the place are drawings too, each saying where it is needed", String.valueOf(props.get("holder")).contains("T22: phone, paper or house") && String.valueOf(props.get("from")).contains("megaphone") && String.valueOf(props.get("parts")).contains("T23"));
        eq("a T10 spec has its times and its labels as lists of text", "ARRAY:STRING|ARRAY:STRING",
            Json.obj(Json.obj(one.get("properties")).get("times")).get("type") + ":" + Json.obj(Json.obj(Json.obj(one.get("properties")).get("times")).get("items")).get("type") + "|"
            + Json.obj(Json.obj(one.get("properties")).get("labels")).get("type") + ":" + Json.obj(Json.obj(Json.obj(one.get("properties")).get("labels")).get("items")).get("type"));
        eq("a T08 spec has its formula and its result as text fields", "STRING|STRING",
            Json.obj(Json.obj(one.get("properties")).get("formula")).get("type") + "|" + Json.obj(Json.obj(one.get("properties")).get("result")).get("type"));
        eq("a number's formula is one of the closed list", "[sum, difference, product, ratio, percent, percent_of]",
            String.valueOf(Json.obj(Json.obj(Json.obj(Json.obj(Json.obj(one.get("properties")).get("numbers")).get("items")).get("properties")).get("formula")).get("enum")));
        yes("the Slides request sends the scene prompt without its INPUT template, then his filled one", partText(sr).startsWith("# scene\nRules.\n\n## INPUT (filled in") && partText(sr).contains("Na 10 000 kobiet 20 ma.") && !partText(sr).contains("FORMAT: text"));
        eq("a text with no middle sections is refused", "IllegalArgumentException:no middle sections in the input", thrown(() -> Gemini.sceneRequest("p", "FORMAT: json\n[intro]\nHi.\n\n[outro]\nBye.")));
        String sa = Gemini.sceneAnswer("```json\n{\"sections\":{\"2\":{\"idea\":\"x\",\"recipe\":\"none\",\"steps\":[]},\"1\":{\"idea\":\"Only 20 of 10 000.\",\"recipe\":\"T02\",\"n\":\"10 000\",\"k\":\"20\",\"spread\":true,"
            + "\"numbers\":[{\"name\":\"p\",\"formula\":\"percent\",\"inputs\":[\"20\",\"10 000\"]}],\"steps\":[{\"cue\":\"kobiet\",\"show\":\"dots\"}]},\"9\":{\"recipe\":\"T02\"}}}\n```", sin);
        java.util.List<Object> ss = Json.list(Json.obj(Json.parse(sa)).get("sections"));
        eq("the answer's specs become a list in his order, sections it made up dropped", "1,2", Json.str(Json.obj(ss.get(0)), "id") + "," + Json.str(Json.obj(ss.get(1)), "id") + (ss.size() == 2 ? "" : " +" + (ss.size() - 2)));
        java.util.Map<String, Object> s1 = Json.obj(ss.get(0));
        eq("a spec is passed on whole for the page to check (numbers as text, lists, true/false)", "T02|10 000|true|percent|20,10 000|kobiet",
            Json.str(s1, "recipe") + "|" + Json.str(s1, "n") + "|" + s1.get("spread") + "|" + Json.str(Json.obj(Json.list(s1.get("numbers")).get(0)), "formula") + "|"
            + String.join(",", new String[]{Json.str(Json.list(Json.obj(Json.list(s1.get("numbers")).get(0)).get("inputs")).get(0)), Json.str(Json.list(Json.obj(Json.list(s1.get("numbers")).get(0)).get("inputs")).get(1))}) + "|"
            + Json.str(Json.obj(Json.list(s1.get("steps")).get(0)), "cue"));
        String sl = Gemini.sceneAnswer("{\"sections\":[{\"id\":\"2\",\"idea\":\"y\",\"recipe\":\"none\",\"steps\":[]},{\"id\":\"1\",\"idea\":\"x\",\"recipe\":\"T07\",\"rows\":[\"a\"],\"steps\":[]},{\"id\":\"9\",\"recipe\":\"T02\"}]}", sin);
        java.util.List<Object> sll = Json.list(Json.obj(Json.parse(sl)).get("sections"));
        eq("a list answer comes back in his order by id, a made-up id dropped", "1:T07,2:none", Json.str(Json.obj(sll.get(0)), "id") + ":" + Json.str(Json.obj(sll.get(0)), "recipe") + "," + Json.str(Json.obj(sll.get(1)), "id") + ":" + Json.str(Json.obj(sll.get(1)), "recipe") + (sll.size() == 2 ? "" : " +"));
        String sm = Gemini.sceneAnswer("{\"sections\":{\"1\":{\"idea\":\"x\",\"recipe\":\"T07\",\"rows\":[\"a\"],\"steps\":[{\"cue\":\"Na\",\"show\":\"\"}]}}}", sin);
        java.util.Map<String, Object> s2 = Json.obj(Json.list(Json.obj(Json.parse(sm)).get("sections")).get(1));
        eq("a section Gemini left out comes back as no picture, with the reason", "2|none|Gemini left this section out", Json.str(s2, "id") + "|" + Json.str(s2, "recipe") + "|" + Json.str(s2, "why"));
        eq("a Slides answer without sections is refused", "GeminiException:Gemini's answer has no sections", thrown(() -> Gemini.sceneAnswer("{\"x\":1}", sin)));
        eq("a Slides answer that is not JSON is refused", "GeminiException:Gemini's answer could not be read", thrown(() -> Gemini.sceneAnswer("T02 for 1", sin)));

        System.out.println("AiT: " + pass + " passed, " + fail + " failed");
        if (fail > 0) System.exit(1);
    }

    static String idsTexts(String answer) {
        StringBuilder b = new StringBuilder();
        for (Object o : Json.list(Json.obj(Json.parse(answer)).get("sections"))) { if (b.length() > 0) b.append('|'); b.append(Json.str(Json.obj(o), "id")).append(':').append(Json.str(Json.obj(o), "text")); }
        return b.toString();
    }
    static String changesOf(String answer) {
        StringBuilder b = new StringBuilder();
        for (Object o : Json.list(Json.obj(Json.parse(answer)).get("changed"))) { if (b.length() > 0) b.append(','); b.append(Json.str(Json.obj(o), "where")).append(' ').append(Json.str(Json.obj(o), "what")); }
        return b.toString();
    }

    static String partText(String req) {
        Object c = Json.obj(Json.parse(req)).get("contents");
        return Json.str(Json.obj(Json.list(Json.obj(Json.list(c).get(0)).get("parts")).get(0)), "text");
    }
}
