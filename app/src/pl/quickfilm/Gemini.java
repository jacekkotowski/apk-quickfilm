package pl.quickfilm;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Writing help from Google's Gemini API (free tier, the user's own key). No Android imports.
 * Copied from Stash Reader's Gemini.java (apk-news-reader) and cut down to what QuickFilm needs: the model is now chosen
 * by the user (Settings), the request is one of the prompts pack (prompts/*.md) with the INPUT filled, and the answer
 * is JSON shaped by prompts/answer.schema.json. Only the model, the address and the header name below would change
 * if Google changes the API.
 */
final class Gemini {
    private Gemini() {}

    /** The model (0.50, his word "Just use a better model then"): splits and keeps his words where flash-lite did not
     *  (measured 2026-12-22); its free limit ran out after about 15 requests in a day with his key. */
    static final String DEFAULT_MODEL = "gemini-3.5-flash";
    /** The default before 0.50; Settings stored it with every save, so a stored one is read as the new default. */
    static final String OLD_DEFAULT = "gemini-3.5-flash-lite";
    static final String BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
    static final String KEY_HEADER = "x-goog-api-key";
    /** Characters of the prompt plus input sent at most. */
    static final int MAX_TEXT = 60000;

    static class GeminiException extends Exception { GeminiException(String m) { super(m); } }
    /** HTTP 429 or RESOURCE_EXHAUSTED: the free limit is used up for now. */
    static final class Limit extends GeminiException { Limit(String m) { super(m); } }

    /** The model name as it may go into the address: letters, digits, dot, dash, underscore; else the default. */
    static String cleanModel(String model) {
        String m = model == null ? "" : model.trim();
        if (m.startsWith("models/")) m = m.substring(7);
        return m.matches("[A-Za-z0-9._-]{1,80}") ? m : DEFAULT_MODEL;
    }

    /** The model to use from what the preferences hold: nothing or the old default -> the default; else cleanModel. */
    static String storedModel(String stored) {
        String m = cleanModel(stored);
        return OLD_DEFAULT.equals(m) ? DEFAULT_MODEL : m;
    }

    static String endpoint(String base, String model) { return base + cleanModel(model) + ":generateContent"; }

    /** The key for display: first 4 and last 4 characters, the rest as dots. Short keys show only dots. */
    static String mask(String key) {
        if (key == null || key.isEmpty()) return "";
        if (key.length() <= 12) return "••••••••";
        return key.substring(0, 4) + "••••••••" + key.substring(key.length() - 4);
    }

    /** What to store when the page sends a key: nothing new (empty, or the masked text it was shown) keeps the old one. */
    static String keyToStore(String sent, String current) {
        String s = sent == null ? "" : sent.trim();
        if (s.isEmpty() || s.indexOf('•') >= 0) return current == null ? "" : current;
        return s;
    }

    /** JSON string contents: quotes, backslashes and control characters escaped. */
    static String esc(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default: if (c < 0x20) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.toString();
    }

    private static final Pattern TYPE = Pattern.compile("(\"type\"\\s*:\\s*\")([A-Za-z]+)(\")");

    /** Gemini's schema dialect writes the types in capitals (OBJECT, STRING); the pack's file uses JSON Schema's lower case. */
    static String schemaForGemini(String schema) {
        Matcher m = TYPE.matcher(schema);
        StringBuffer b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(m.group(1) + m.group(2).toUpperCase(java.util.Locale.ROOT) + m.group(3)));
        m.appendTail(b);
        return b.toString();
    }

    /** A tiny request to check that the key is accepted. */
    static String pingRequest() { return "{\"contents\":[{\"parts\":[{\"text\":\"Reply with the single word OK.\"}]}]}"; }

    /**
     * One task of the prompts pack. promptText is the prompt file (his version if he saved one); input is the filled INPUT block,
     * written by the page. The answer comes back as JSON shaped by schema (answer.schema.json).
     */
    static String taskRequest(String promptText, String input, String schema) {
        String t = promptText + "\n\n## INPUT (filled in; answer as FORMAT: json)\n\n" + input;
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":"
                + schemaForGemini(schema) + "}}";
    }

    // ---- 0.17: the app's Write and Cut. Gemini answers exactly his sections (their ids are the schema's required keys, so
    // it cannot split, add, drop or rename one) in a small schema: the pack's answer.schema.json (photos, code, columns,
    // YouTube, sources) cost ~1,200 tokens a request and invited fields nobody reads. ----

    private static final Pattern MARKER = Pattern.compile("(?m)^\\[(intro|outro|\\d+)\\][ \\t]*$");

    /** His section ids, in order, from the INPUT's [intro] [1] ... [outro] lines. */
    static List<String> sectionIds(String input) {
        List<String> ids = new java.util.ArrayList<>();
        Matcher m = MARKER.matcher(input == null ? "" : input);
        while (m.find()) if (!ids.contains(m.group(1))) ids.add(m.group(1));
        return ids;
    }

    /** His text of each section, as it stands under its marker in the INPUT. */
    static Map<String, String> sectionTexts(String input) {
        Map<String, String> out = new java.util.LinkedHashMap<>();
        String s = input == null ? "" : input;
        Matcher m = MARKER.matcher(s);
        String id = null; int from = 0;
        while (m.find()) {
            if (id != null && !out.containsKey(id)) out.put(id, s.substring(from, m.start()).trim());
            id = m.group(1); from = m.end();
        }
        if (id != null && !out.containsKey(id)) out.put(id, s.substring(from).trim());
        return out;
    }

    private static String strList(List<String> l) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < l.size(); i++) b.append(i > 0 ? "," : "").append('"').append(esc(l.get(i))).append('"');
        return b.append(']').toString();
    }

    /** The "changed" property of the app's answers (Write, Cut, Code), in Gemini's dialect. */
    private static final String CHANGED = "\"changed\":{\"type\":\"ARRAY\",\"items\":{\"type\":\"OBJECT\",\"properties\":{"
            + "\"where\":{\"type\":\"STRING\"},\"what\":{\"type\":\"STRING\",\"enum\":[\"cut\",\"changed\",\"added\"]},"
            + "\"was\":{\"type\":\"STRING\"},\"why\":{\"type\":\"STRING\"}},\"required\":[\"where\",\"what\",\"why\"],"
            + "\"propertyOrdering\":[\"where\",\"what\",\"was\",\"why\"]}}";

    /** The answer's shape for Write and Cut, in Gemini's dialect: the changes first, then one text per section of his. */
    static String appSchema(List<String> ids) {
        StringBuilder p = new StringBuilder();
        for (String id : ids) p.append(p.length() > 0 ? "," : "").append('"').append(esc(id)).append("\":{\"type\":\"STRING\"}");
        return "{\"type\":\"OBJECT\",\"properties\":{" + CHANGED + ","
                + "\"sections\":{\"type\":\"OBJECT\",\"properties\":{" + p + "},\"required\":" + strList(ids) + ",\"propertyOrdering\":" + strList(ids) + "}},"
                + "\"required\":[\"changed\",\"sections\"],\"propertyOrdering\":[\"changed\",\"sections\"]}";
    }

    /** The prompt without its own INPUT template (the filled INPUT follows it); unchanged when it has none. */
    static String withoutInputTemplate(String prompt) {
        Matcher m = Pattern.compile("(?m)^## INPUT[ \\t]*$").matcher(prompt);
        int at = -1;
        while (m.find()) at = m.start();
        return at < 0 ? prompt : prompt.substring(0, at).replaceAll("\\s+$", "") + "\n\n";
    }

    /** Write or Cut from the app: his prompt, the filled INPUT, the small schema with his section ids. */
    static String appRequest(String promptText, String input) {
        List<String> ids = sectionIds(input);
        if (ids.isEmpty()) throw new IllegalArgumentException("no sections in the input");
        String t = withoutInputTemplate(promptText).replaceAll("\\s+$", "") + "\n\n## INPUT (filled in; answer as FORMAT: json)\n\n" + input;
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":"
                + appSchema(ids) + "}}";
    }

    /** Gemini's "changed" list as the page reads it: each {where, what, was, why}, all text. */
    private static StringBuilder changes(Map<String, Object> o) {
        StringBuilder ch = new StringBuilder();
        List<Object> given = Json.list(o.get("changed"));
        if (given != null) for (Object c : given) {
            Map<String, Object> m = Json.obj(c);
            if (m == null) continue;
            ch.append(ch.length() > 0 ? "," : "").append("{\"where\":\"").append(esc(Json.str(m, "where"))).append("\",\"what\":\"").append(esc(Json.str(m, "what")))
              .append("\",\"was\":\"").append(esc(Json.str(m, "was"))).append("\",\"why\":\"").append(esc(Json.str(m, "why"))).append("\"}");
        }
        return ch;
    }

    // ---- 0.20: the Code button. One code slide: Gemini writes A, B and the cross word from his section's text with the
    // columns prompt (his version if he saved one). Lines are never cut here: the page names one over 18 characters. ----

    /** The Code answer's shape: the changes, A, B and the cross word, all required. */
    static String codeSchema() {
        return "{\"type\":\"OBJECT\",\"properties\":{" + CHANGED + ","
                + "\"a\":{\"type\":\"STRING\",\"description\":\"column A: code lines joined by newlines, each line at most 18 characters\"},"
                + "\"b\":{\"type\":\"STRING\",\"description\":\"column B: code lines joined by newlines, each line at most 18 characters\"},"
                + "\"cross_word\":{\"type\":\"STRING\",\"description\":\"one word copied from his narration, from the first sentence about B, not said before it\"}},"
                + "\"required\":[\"changed\",\"a\",\"b\",\"cross_word\"],\"propertyOrdering\":[\"changed\",\"a\",\"b\",\"cross_word\"]}";
    }

    /** The Code request: his columns prompt without its INPUT template, the filled INPUT, the code schema. */
    static String codeRequest(String promptText, String input) {
        String t = withoutInputTemplate(promptText).replaceAll("\\s+$", "") + "\n\n## INPUT (filled in; answer as FORMAT: json)\n\n" + (input == null ? "" : input);
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":"
                + codeSchema() + "}}";
    }

    /** Gemini's Code answer as the page reads it: {"changed": [...], "a", "b", "cross"}. No A or no B is refused. */
    static String codeAnswer(String text) throws GeminiException {
        Map<String, Object> o = Json.obj(parseOrNull(stripFences(text == null ? "" : text)));
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        String a = Json.str(o, "a"), b = Json.str(o, "b");
        if (a.trim().isEmpty() || b.trim().isEmpty()) throw new GeminiException("Gemini's answer has no code for A and B");
        return "{\"changed\":[" + changes(o) + "],\"a\":\"" + esc(a) + "\",\"b\":\"" + esc(b) + "\",\"cross\":\"" + esc(Json.str(o, "cross_word").trim()) + "\"}";
    }

    // ---- 0.65: "Fill it for me" (prompts/fill.md): the empty blanks of one picture. The page sends the picture's blanks with
    // his text, and the answer's shape (js/core/filling.js); it reads the answer by rules, so only its shape is checked here. ----

    /** The request; ask = {"input": the blanks and his text, "schema": the answer's shape in Gemini's dialect, as text}. */
    static String fillRequest(String promptText, String ask) {
        Map<String, Object> o = Json.obj(parseOrNull(ask == null ? "" : ask));
        String in = o == null ? "" : Json.str(o, "input"), schema = o == null ? "" : Json.str(o, "schema");
        if (in.isEmpty() || Json.obj(parseOrNull(schema)) == null) throw new IllegalArgumentException("no blanks to fill");
        String t = withoutInputTemplate(promptText).trim() + "\n\n## Now this one\n\n" + in;
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":" + schema + "}}";
    }

    /** The answer as the page reads it: the object itself. */
    static String fillAnswer(String text) throws GeminiException {
        String s = stripFences(text == null ? "" : text);
        if (Json.obj(parseOrNull(s)) == null) throw new GeminiException("Gemini's answer could not be read");
        return s;
    }

    // ---- 0.40: the Slides button (prompts/scene.md). One request for the film: for each middle section a scene spec in a
    // closed vocabulary (recipe, its params, numbers as formulas, one cue word a step). Nothing is checked here but its
    // shape: the page checks every number and cue word against his text (js/core/scene.js) before he may accept. ----

    static final String[] SCENE_RECIPES = {"T02", "T05", "T07", "T08", "T10", "T11", "T12", "T21", "T22", "T23", "T24", "T25", "none"};   // 0.41: T08 a formula, 0.42: T11 said vs truth, 0.43: T12 people (n, k, label), 0.44: T10 times, 0.73: T21-T24 pictures of things, 0.77: T25 side by side
    /** The drawings of js/core/things.js, by name (things_test.js checks that the two lists are the same). */
    static final String[] THINGS = {"phone", "laptop", "person", "group", "internet", "wifi", "radio", "server", "cloud", "app", "network", "message", "key", "lock", "safe", "paper", "check", "checks", "megaphone", "power", "clock", "money", "house", "heart", "place", "idea", "gear", "warning", "search", "man", "woman", "standing_man", "standing_woman", "child", "bed", "table", "pot", "oven", "cup", "bread", "apple", "sun", "moon", "tree", "water", "fire", "dog", "car", "train", "plane", "bicycle", "book", "pencil", "calendar", "camera", "mail", "pill", "medical", "star", "flag", "question", "no", "scale", "chart"};
    static final String[] SCENE_FORMULAS = {"sum", "difference", "product", "ratio", "percent", "percent_of"};

    private static String strEnum(String[] v) { return strList(java.util.Arrays.asList(v)); }

    /** His middle section ids ([1] ... [n]), in order. */
    static List<String> middleIds(String input) {
        List<String> out = new java.util.ArrayList<>();
        for (String id : sectionIds(input)) if (!id.equals("intro") && !id.equals("outro")) out.add(id);
        return out;
    }

    /** One section's scene spec, in Gemini's dialect. */
    static String sceneSpecSchema() {
        String s = "{\"type\":\"STRING\"}", list = "{\"type\":\"ARRAY\",\"items\":{\"type\":\"STRING\"}}";
        String[] order = {"id", "idea", "recipe", "why", "title", "numbers", "n", "k", "label", "spread", "a_value", "a_words", "b_value", "b_words", "scale_low", "scale_high", "unit", "rows", "formula", "result", "said", "said_by", "truth", "truth_by", "times", "labels", "from", "to", "parts", "holder", "things", "steps"};
        String thing = "{\"type\":\"STRING\",\"enum\":" + strEnum(THINGS) + "}", drawing = thing.substring(0, thing.length() - 1) + ",\"description\":\"";
        return "{\"type\":\"OBJECT\",\"properties\":{"
                + "\"id\":{\"type\":\"STRING\",\"description\":\"the section's number as in the INPUT: [1] is 1\"},"
                + "\"idea\":{\"type\":\"STRING\",\"description\":\"the one idea of the section, one sentence\"},"
                + "\"recipe\":{\"type\":\"STRING\",\"enum\":" + strEnum(SCENE_RECIPES) + "},"
                + "\"why\":{\"type\":\"STRING\",\"description\":\"with recipe none: why no recipe fits\"},"
                + "\"title\":" + s + ","
                + "\"numbers\":{\"type\":\"ARRAY\",\"items\":{\"type\":\"OBJECT\",\"properties\":{\"name\":" + s + ",\"formula\":{\"type\":\"STRING\",\"enum\":" + strEnum(SCENE_FORMULAS) + "},"
                + "\"inputs\":" + list + "},\"required\":[\"name\",\"formula\",\"inputs\"],\"propertyOrdering\":[\"name\",\"formula\",\"inputs\"]}},"
                + "\"n\":" + s + ",\"k\":" + s + ",\"label\":" + s + ",\"spread\":{\"type\":\"BOOLEAN\"},"
                + "\"a_value\":" + s + ",\"a_words\":" + list + ",\"b_value\":" + s + ",\"b_words\":" + list + ","
                + "\"scale_low\":" + s + ",\"scale_high\":" + s + ",\"unit\":" + s + ",\"rows\":" + list + ",\"formula\":" + s + ",\"result\":" + s + ","
                + "\"said\":" + s + ",\"said_by\":" + s + ",\"truth\":" + s + ",\"truth_by\":" + s + ",\"times\":" + list + ",\"labels\":" + list + ","
                + "\"from\":" + drawing + "T21: the first end. T23: the thing that has parts. Needed there\"},\"to\":" + drawing + "T21: the other end. Needed there\"},"
                + "\"parts\":{\"type\":\"STRING\",\"description\":\"T23: how many parts, in digits. Needed there\"},"
                + "\"holder\":" + drawing + "T22: phone, paper or house, nothing else. T23: where the parts are kept. Needed in both\"},"
                + "\"things\":{\"type\":\"ARRAY\",\"items\":{\"type\":\"OBJECT\",\"properties\":{\"thing\":" + thing + ",\"label\":{\"type\":\"STRING\",\"description\":\"T24, T25: 2 to 5 words of his that tell what happens to what, as ice blocks the valve. T21, T22: the name\"},\"off\":{\"type\":\"BOOLEAN\",\"description\":\"true: crossed out\"}},\"required\":[\"thing\",\"label\"],\"propertyOrdering\":[\"thing\",\"label\",\"off\"]}},"
                + "\"steps\":{\"type\":\"ARRAY\",\"items\":{\"type\":\"OBJECT\",\"properties\":{\"cue\":{\"type\":\"STRING\",\"description\":\"words copied exactly from his narration\"},"
                + "\"show\":" + s + "},\"required\":[\"cue\",\"show\"],\"propertyOrdering\":[\"cue\",\"show\"]}}},"
                + "\"required\":[\"id\",\"idea\",\"recipe\",\"steps\"],\"propertyOrdering\":" + strEnum(order) + "}";
    }

    /** The Slides answer's shape: a list of specs, each naming its section (0.45: one shape for any number of sections; one
     * copy per section made Gemini refuse 8 sections and up, HTTP 400 "too many states"). ids is kept for the callers. */
    static String sceneSchema(List<String> ids) {
        return "{\"type\":\"OBJECT\",\"properties\":{\"sections\":{\"type\":\"ARRAY\",\"items\":" + sceneSpecSchema() + "}},\"required\":[\"sections\"]}";
    }

    /** The Slides request: his scene prompt without its INPUT template, the filled INPUT (his whole script), the scene schema. */
    static String sceneRequest(String promptText, String input) {
        List<String> ids = middleIds(input);
        if (ids.isEmpty()) throw new IllegalArgumentException("no middle sections in the input");
        String t = withoutInputTemplate(promptText).replaceAll("\\s+$", "") + "\n\n## INPUT (filled in; answer as FORMAT: json)\n\n" + input;
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":"
                + sceneSchema(ids) + "}}";
    }

    /** Any parsed JSON value written back as JSON (maps, lists, text, numbers, true/false, null). */
    static String toJson(Object o) {
        if (o == null) return "null";
        if (o instanceof String) return "\"" + esc((String) o) + "\"";
        if (o instanceof Boolean) return o.toString();
        if (o instanceof Double) { double d = (Double) o; return d == Math.rint(d) && Math.abs(d) < 1e15 ? Long.toString((long) d) : Double.toString(d); }
        StringBuilder b = new StringBuilder();
        List<Object> l = Json.list(o);
        if (l != null) { b.append('['); for (int i = 0; i < l.size(); i++) b.append(i > 0 ? "," : "").append(toJson(l.get(i))); return b.append(']').toString(); }
        Map<String, Object> m = Json.obj(o);
        if (m == null) return "null";
        b.append('{');
        for (Map.Entry<String, Object> e : m.entrySet()) b.append(b.length() > 1 ? "," : "").append('"').append(esc(e.getKey())).append("\":").append(toJson(e.getValue()));
        return b.append('}').toString();
    }

    /**
     * Gemini's Slides answer as the page reads it: {"sections": [{id, ...its spec}]} for each middle section of his, in his
     * order. A section it left out comes back as recipe "none" with the reason; one it made up is dropped.
     */
    static String sceneAnswer(String text, String input) throws GeminiException {
        Map<String, Object> o = Json.obj(parseOrNull(stripFences(text == null ? "" : text)));
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        Map<String, Object> secs = Json.obj(o.get("sections"));
        List<Object> list = Json.list(o.get("sections"));
        if (secs == null && list != null) {   // 0.45: a list of specs, each with its id; the first one for an id counts
            secs = new java.util.LinkedHashMap<>();
            for (Object x : list) { Map<String, Object> m = Json.obj(x); if (m != null && !secs.containsKey(Json.str(m, "id").trim())) secs.put(Json.str(m, "id").trim(), m); }
        }
        if (secs == null) throw new GeminiException("Gemini's answer has no sections");
        StringBuilder sb = new StringBuilder();
        for (String id : middleIds(input)) {
            Map<String, Object> spec = Json.obj(secs.get(id));
            sb.append(sb.length() > 0 ? "," : "").append("{\"id\":\"").append(esc(id)).append('"');
            if (spec == null) sb.append(",\"recipe\":\"none\",\"why\":\"Gemini left this section out\"");
            else for (Map.Entry<String, Object> e : spec.entrySet()) if (!e.getKey().equals("id")) sb.append(",\"").append(esc(e.getKey())).append("\":").append(toJson(e.getValue()));
            sb.append('}');
        }
        return "{\"sections\":[" + sb + "]}";
    }

    /**
     * Gemini's Write/Cut answer as the page reads it: {"changed": [...], "sections": [{id, text}] in his order}. A section it
     * left empty ("-" or blank) or left out keeps his text; one it made up is dropped; each is added to "changed".
     */
    static String appAnswer(String text, String input) throws GeminiException {
        Map<String, Object> o = Json.obj(parseOrNull(stripFences(text == null ? "" : text)));
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        Map<String, Object> secs = Json.obj(o.get("sections"));
        if (secs == null) throw new GeminiException("Gemini's answer has no sections");
        Map<String, String> his = sectionTexts(input);
        StringBuilder ch = changes(o), sb = new StringBuilder();
        for (Map.Entry<String, String> e : his.entrySet()) {
            String t = Json.str(secs.get(e.getKey())).trim();
            if (t.isEmpty() || t.equals("-")) {
                t = e.getValue();
                ch.append(ch.length() > 0 ? "," : "").append("{\"where\":\"").append(esc(e.getKey()))
                  .append("\",\"what\":\"kept\",\"was\":\"\",\"why\":\"Gemini left this section empty; your text is kept\"}");
            }
            sb.append(sb.length() > 0 ? "," : "").append("{\"id\":\"").append(esc(e.getKey())).append("\",\"text\":\"").append(esc(t)).append("\"}");
        }
        for (String k : secs.keySet()) if (!his.containsKey(k))
            ch.append(ch.length() > 0 ? "," : "").append("{\"where\":\"").append(esc(k))
              .append("\",\"what\":\"dropped\",\"was\":\"\",\"why\":\"Gemini made up a section you do not have; left out\"}");
        return "{\"changed\":[" + ch + "],\"sections\":[" + sb + "]}";
    }

    // ---- 0.45: Write answers a free list of sections. Before, his ids were the schema's only keys and a new one was dropped,
    // so Write could not split a section holding several points, whatever write.md said (his phone, 2026-12-22). ----

    /** Write's answer shape: the changes, then a list of {id, text}: intro, 1 .. n (as many as his points), outro. */
    static String writeSchema() {
        return "{\"type\":\"OBJECT\",\"properties\":{" + CHANGED + ","
                + "\"sections\":{\"type\":\"ARRAY\",\"items\":{\"type\":\"OBJECT\",\"properties\":{\"id\":{\"type\":\"STRING\",\"description\":\"intro, 1, 2, ... n, outro\"},"
                + "\"text\":{\"type\":\"STRING\"}},\"required\":[\"id\",\"text\"],\"propertyOrdering\":[\"id\",\"text\"]}}},"
                + "\"required\":[\"changed\",\"sections\"],\"propertyOrdering\":[\"changed\",\"sections\"]}";
    }

    /** Write from the app: his prompt, the filled INPUT, the free-list schema. */
    static String writeRequest(String promptText, String input) {
        if (sectionIds(input).isEmpty()) throw new IllegalArgumentException("no sections in the input");
        String t = withoutInputTemplate(promptText).replaceAll("\\s+$", "") + "\n\n## INPUT (filled in; answer as FORMAT: json)\n\n" + input;
        if (t.length() > MAX_TEXT) throw new IllegalArgumentException("too long");
        return "{\"contents\":[{\"parts\":[{\"text\":\"" + esc(t) + "\"}]}],\"generationConfig\":{\"responseMimeType\":\"application/json\",\"responseSchema\":"
                + writeSchema() + "}}";
    }

    /**
     * Gemini's Write answer as the page reads it: {"changed": [...], "sections": [intro, 1 .. n, outro]}. The middle sections
     * are numbered again in the order given; an empty one ("-" or blank) is left out and listed; an intro or outro left out or
     * empty keeps his text. No middle section at all is refused.
     */
    static String writeAnswer(String text, String input) throws GeminiException {
        Map<String, Object> o = Json.obj(parseOrNull(stripFences(text == null ? "" : text)));
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        List<Object> secs = Json.list(o.get("sections"));
        if (secs == null) throw new GeminiException("Gemini's answer has no sections");
        Map<String, String> his = sectionTexts(input);
        StringBuilder ch = changes(o);
        String intro = null, outro = null;
        List<String> mids = new java.util.ArrayList<>();
        for (Object s : secs) {
            Map<String, Object> m = Json.obj(s);
            if (m == null) continue;
            String id = Json.str(m, "id").trim().toLowerCase(java.util.Locale.ROOT), t = Json.str(m, "text").trim();
            boolean empty = t.isEmpty() || t.equals("-");
            if (id.equals("intro")) { if (intro == null && !empty) intro = t; continue; }
            if (id.equals("outro")) { if (outro == null && !empty) outro = t; continue; }
            if (empty) ch.append(ch.length() > 0 ? "," : "").append("{\"where\":\"").append(esc(id))
                    .append("\",\"what\":\"dropped\",\"was\":\"\",\"why\":\"Gemini left this section empty; left out\"}");
            else mids.add(t);
        }
        if (mids.isEmpty()) throw new GeminiException("Gemini's answer has no middle sections");
        if (intro == null) intro = his.containsKey("intro") ? his.get("intro") : "";
        if (outro == null) outro = his.containsKey("outro") ? his.get("outro") : "";
        StringBuilder sb = new StringBuilder("{\"id\":\"intro\",\"text\":\"" + esc(intro) + "\"}");
        for (int i = 0; i < mids.size(); i++) sb.append(",{\"id\":\"").append(i + 1).append("\",\"text\":\"").append(esc(mids.get(i))).append("\"}");
        sb.append(",{\"id\":\"outro\",\"text\":\"").append(esc(outro)).append("\"}");
        return "{\"changed\":[" + ch + "],\"sections\":[" + sb + "]}";
    }

    /** The model's text from a generateContent answer, or a GeminiException with a short message. */
    static String replyText(int code, String body, String model) throws GeminiException {
        Object root = parseOrNull(body == null ? "" : body);
        Map<String, Object> o = Json.obj(root);
        if (code != 200 || (o != null && o.get("error") != null)) {
            Map<String, Object> e = o == null ? null : Json.obj(o.get("error"));
            if (code == 429 || Json.str(e, "status").equals("RESOURCE_EXHAUSTED")) throw new Limit(errorMessage(code, body, model));
            if (code == 503) throw new Busy(errorMessage(code, body, model));
            throw new GeminiException(errorMessage(code, body, model));
        }
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        List<Object> cands = Json.list(o.get("candidates"));
        StringBuilder out = new StringBuilder();
        if (cands != null && !cands.isEmpty()) {
            Map<String, Object> c0 = Json.obj(cands.get(0));
            Map<String, Object> content = c0 == null ? null : Json.obj(c0.get("content"));
            List<Object> parts = content == null ? null : Json.list(content.get("parts"));
            if (parts != null) for (Object p : parts) { String t = Json.str(Json.obj(p), "text"); if (!t.isEmpty()) out.append(t); }
        }
        if (out.length() == 0) {
            Map<String, Object> fb = Json.obj(o.get("promptFeedback"));
            String block = Json.str(fb, "blockReason");
            throw new GeminiException(block.isEmpty() ? "Gemini returned no text" : "Gemini declined to read this (" + block + ")");
        }
        return out.toString();
    }

    private static Object parseOrNull(String t) {
        try { return Json.parse(t); } catch (RuntimeException e) { return null; }
    }

    static String stripFences(String t) {
        String s = t.trim();
        if (s.startsWith("```")) {
            int nl = s.indexOf('\n');
            s = nl < 0 ? "" : s.substring(nl + 1);
            if (s.endsWith("```")) s = s.substring(0, s.length() - 3);
        }
        return s.trim();
    }

    /** The answer's JSON text (fences removed) when it is an object with a "changed" list; the page reads it. */
    static String parseAnswer(String text) throws GeminiException {
        String s = stripFences(text == null ? "" : text);
        Map<String, Object> o = Json.obj(parseOrNull(s));
        if (o == null) throw new GeminiException("Gemini's answer could not be read");
        if (Json.list(o.get("changed")) == null) throw new GeminiException("Gemini's answer has no list of what it changed");
        return s;
    }

    /** A short sentence for a failed call. */
    static String errorMessage(int code, String body, String model) {
        String msg = "", status = "";
        Map<String, Object> o = Json.obj(parseOrNull(body == null ? "" : body));
        Map<String, Object> e = o == null ? null : Json.obj(o.get("error"));
        if (e != null) { msg = Json.str(e, "message"); status = Json.str(e, "status"); }
        if (msg.length() > 200) msg = msg.substring(0, 200);
        if (code == 429 || status.equals("RESOURCE_EXHAUSTED")) return "Gemini's free limit is reached for now. Try again later.";
        if (code == 401 || code == 403 || msg.toLowerCase(java.util.Locale.ROOT).contains("api key")) return "Gemini did not accept the key" + (msg.isEmpty() ? "" : ": " + msg);
        if (code == 404) return "Gemini does not know the model " + cleanModel(model) + ". Check the model name in Settings.";
        return "Gemini answered HTTP " + code + (msg.isEmpty() ? "" : ": " + msg);
    }

    /** Sends one request and returns the model's text. The key goes in a header, never in the address. */
    static String ask(String key, String model, String requestJson, String agent) throws IOException, GeminiException {
        return ask(BASE, key, model, requestJson, agent);
    }

    /** As ask, with the address's start given (the PC tests use a local server). */
    static String ask(String base, String key, String model, String requestJson, String agent) throws IOException, GeminiException {
        return askOnce(base, key, model, requestJson, agent, new String[1]);
    }

    /** Gemini is busy for now (HTTP 503), or gave no answer in time. */
    static class Busy extends GeminiException { Busy(String m) { super(m); } }

    // ---- 0.57 (his ask): when the model is busy, silent or at its free limit, gemini-3.5-flash-lite is asked once with the
    // same request (each model has its own free count), and the answer says which one it was. The two repeats after a 503
    // (0.47) are gone: 9 of 9 brought nothing on 2026-12-23 and they use up the free 5 requests a minute. ----

    static final String LITE = "gemini-3.5-flash-lite";
    /** How long a model may take to answer. The one Flash answer timed took 55.5 s (a short Cut, 2026-12-23); two others gave none in 240 s. */
    static int READ_MS = 120000;

    /** The text, the model that wrote it, and that in a sentence for him. */
    static final class Reply {
        final String text, model, by;
        Reply(String text, String model, String by) { this.text = text; this.model = model; this.by = by; }
    }
    /** The model Google says wrote the answer: on 2026-12-23 a request to gemini-3.5-flash was answered by gemini-3.6-flash. */
    static String wroteIt(String body, String asked) {
        String v = Json.str(Json.obj(parseOrNull(body == null ? "" : body)), "modelVersion").trim();
        return v.isEmpty() ? asked : v;
    }
    private static Reply reply(String base, String key, String asked, String requestJson, String agent, String why) throws IOException, GeminiException {
        String[] body = new String[1];
        String text = askOnce(base, key, asked, requestJson, agent, body), who = wroteIt(body[0], asked);
        return new Reply(text, who, why + "Answered by " + who + (who.equals(asked) ? "" : " (asked as " + asked + ")") + ".");
    }
    /** Told while the second model is asked. */
    interface Notice { void say(String text); }

    static Reply askEither(String key, String model, String requestJson, String agent, Notice notice) throws IOException, GeminiException {
        return askEither(BASE, key, model, requestJson, agent, notice);
    }

    static Reply askEither(String base, String key, String model, String requestJson, String agent, Notice notice) throws IOException, GeminiException {
        return askBoth(base, key, model, LITE, requestJson, agent, notice);
    }

    /** 0.65, "Fill it for me": Lite first (2 s against 28-117 s of Flash on 2026-12-26, every number right), then his model. */
    static Reply askLite(String key, String model, String requestJson, String agent, Notice notice) throws IOException, GeminiException {
        return askBoth(BASE, key, LITE, model, requestJson, agent, notice);
    }

    /** The first model once; busy, silent or at its free limit: the second one once. */
    static Reply askBoth(String base, String key, String one, String two, String requestJson, String agent, Notice notice) throws IOException, GeminiException {
        final String first = cleanModel(one), second = cleanModel(two), why;
        boolean limit = false, late = false;
        try { return reply(base, key, first, requestJson, agent, ""); }
        catch (Limit e) { if (first.equals(second)) throw e; limit = true; why = first + "'s free limit is reached"; }
        catch (Busy e) { if (first.equals(second)) throw e; why = first + " was busy"; }
        catch (java.net.SocketTimeoutException e) { late = true; why = first + " gave no answer in time"; if (first.equals(second)) throw new Busy(why + ". Try again later."); }
        if (notice != null) notice.say(why + ". Asking " + second + "...");
        try { return reply(base, key, second, requestJson, agent, why + ". "); }
        catch (Limit e) { throw new Limit(limit ? "The free limit is reached for " + first + " and " + second + ". Try again later." : why + " and the free limit of " + second + " is reached. Try again later."); }
        catch (Busy e) { throw new Busy(why + " and " + second + " is busy" + (limit || late ? "" : " too") + ". Try again later."); }
        catch (java.net.SocketTimeoutException e) { throw new Busy(why + " and " + second + (late ? " gave none either" : " gave no answer in time") + ". Try again later."); }
        catch (GeminiException e) { throw new GeminiException(why + ". " + second + ": " + e.getMessage()); }
    }

    /** One request; the raw answer is put in body[0]. */
    static String askOnce(String base, String key, String model, String requestJson, String agent, String[] body) throws IOException, GeminiException {
        HttpURLConnection h = (HttpURLConnection) new URL(endpoint(base, model)).openConnection();
        try {
            h.setConnectTimeout(15000); h.setReadTimeout(READ_MS);
            h.setRequestMethod("POST"); h.setDoOutput(true);
            h.setRequestProperty("User-Agent", agent);
            h.setRequestProperty("Content-Type", "application/json");
            h.setRequestProperty(KEY_HEADER, key);
            try (OutputStream out = h.getOutputStream()) { out.write(requestJson.getBytes(StandardCharsets.UTF_8)); }
            int code = h.getResponseCode();
            InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            if (in != null) {
                try (InputStream i = in) {
                    byte[] b = new byte[8192];
                    for (int n; (n = i.read(b)) > 0; ) { buf.write(b, 0, n); if (buf.size() > 2000000) throw new IOException("Gemini's answer is too large"); }
                }
            }
            body[0] = new String(buf.toByteArray(), StandardCharsets.UTF_8);
            return replyText(code, body[0], model);
        } finally { h.disconnect(); }
    }
}
